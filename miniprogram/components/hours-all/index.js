/**
 * 总经理助理的「工时」（v2.25）：按月看每个工程师（GET /api/assistant/hours，和电脑后台同一份），只看不改。
 * 右上角「导出」：工时表 / 工单台账，生成的 Excel 和电脑后台导出的是同一份（前面是统计表，最后一张是原始数据）。
 * 手机上存不到电脑：只能打开看，或者发到微信聊天。页面调用 refresh() → Promise。
 */
const api = require('../../api/index.js');
const format = require('../../utils/format.js');
const tabbar = require('../../utils/tabbar.js');

function hoursText(min) {
  return (Math.round((min || 0) / 6) / 10).toFixed(1) + 'h';
}
function pad2(n) { return (n < 10 ? '0' : '') + n; }

const BAR_MAX = 80; // 最高那根柱子的高度（rpx）

/** 全组每天的工时加起来，一天一根柱子；有人缺离场卡的那天是红的（后台 v2.22 起才带这个标记） */
function buildBars(engineers, year, month) {
  const dim = new Date(year, month, 0).getDate();
  const min = [];
  const miss = [];
  for (let i = 0; i <= dim; i++) { min.push(0); miss.push(false); }
  engineers.forEach((e) => {
    (e.days || []).forEach((x) => {
      const t = format.parseTime(x.date);
      if (!t || t.getDate() > dim) return;
      min[t.getDate()] += x.minutes || 0;
      if (x.missing) miss[t.getDate()] = true;
    });
  });
  const max = Math.max.apply(null, min.concat([60]));
  const bars = [];
  for (let i = 1; i <= dim; i++) {
    bars.push({
      d: i,
      h: min[i] > 0 ? Math.max(8, Math.round(min[i] / max * BAR_MAX)) : (miss[i] ? 24 : 6),
      cls: miss[i] ? 'is-miss' : (min[i] <= 0 ? 'is-none' : (min[i] >= max * 0.7 ? 'is-full' : ''))
    });
  }
  return bars;
}

function toRow(x) {
  const e = x.engineer || {};
  return {
    id: e.id,
    user: e,
    name: e.name || '',
    hours: hoursText(x.totalMinutes),
    tripDays: x.tripDays || 0,
    orderCount: x.orderCount || 0,
    supplement: x.supplementCount || 0,
    missing: x.missingCount || 0,
    band: x.missingCount ? '有 ' + x.missingCount + ' 次缺离场卡，这几天没计工时'
      : (x.supplementCount ? '有 ' + x.supplementCount + ' 次是主管补录的' : (x.totalMinutes ? '打卡齐全' : '这个月还没有到场记录')),
    bandClass: x.missingCount ? 'is-bad' : (x.supplementCount ? 'is-warn' : (x.totalMinutes ? 'is-ok' : 'is-none'))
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
    year: 0,
    month: 0,
    canNext: false,
    sum: { hours: '0.0', people: 0, trip: 0, supplement: 0, missing: 0 },
    bars: [], // 全组这个月每天一根小柱子
    rows: [],
    // 导出
    sheet: '',          // '' | 'pick' | 'done'
    kind: 'hours',      // hours 工时表 | orders 工单台账
    allPeople: true,
    picked: {},
    exporting: false,
    exportError: '',
    file: null          // { path, name, sizeText }
  },
  lifetimes: {
    attached() {
      const n = format.now();
      this.setData({ year: n.getFullYear(), month: n.getMonth() + 1 });
      this.refresh();
    }
  },
  methods: {
    refresh() {
      const y = this.data.year;
      const m = this.data.month;
      if (!y) return Promise.resolve();
      const seq = (this._seq = (this._seq || 0) + 1);
      return api.assistant.hours(y, m, { silent: true }).then((d) => {
        if (seq !== this._seq) return;
        const rows = ((d && d.engineers) || []).map(toRow);
        const bars = buildBars((d && d.engineers) || [], y, m);
        const n = format.now();
        this.setData({
          status: 'ok', errorText: '', rows: rows, bars: bars,
          canNext: y < n.getFullYear() || (y === n.getFullYear() && m < n.getMonth() + 1),
          sum: {
            hours: hoursText((d && d.totalMinutes) || 0).replace('h', ''),
            people: rows.length,
            trip: rows.reduce((s, r) => s + r.tripDays, 0),
            supplement: rows.reduce((s, r) => s + r.supplement, 0),
            missing: rows.reduce((s, r) => s + r.missing, 0)
          }
        });
      }).catch((err) => {
        if (seq !== this._seq) return;
        this.setData({ status: 'error', errorText: (err && err.message) || '加载失败' });
      });
    },

    onRetry() {
      this.setData({ status: 'loading' });
      this.refresh();
    },

    shift(delta) {
      let y = this.data.year;
      let m = this.data.month + delta;
      if (m < 1) { m = 12; y -= 1; }
      if (m > 12) { m = 1; y += 1; }
      this.setData({ year: y, month: m, status: 'loading' }, () => this.refresh());
    },
    onPrev() { this.shift(-1); },
    onNext() { if (this.data.canNext) this.shift(1); },

    onRow(e) {
      const r = this.data.rows[e.currentTarget.dataset.index];
      if (!r) return;
      wx.navigateTo({ url: '/pages/staff-hours/index?id=' + r.id + '&name=' + encodeURIComponent(r.name) + '&y=' + this.data.year + '&m=' + this.data.month });
    },

    /* ---------- 导出 ---------- */
    barHidden(hidden) {
      const pages = getCurrentPages();
      tabbar.setTabBarHidden(pages[pages.length - 1], hidden);
    },
    onExportOpen() {
      this.barHidden(true);
      this.setData({ sheet: 'pick', exportError: '', file: null });
    },
    onSheetClose() {
      if (this.data.exporting) return;
      this.barHidden(false);
      this.setData({ sheet: '' });
    },
    onKind(e) {
      this.setData({ kind: e.currentTarget.dataset.key, exportError: '' });
    },
    onAllPeople() {
      this.setData({ allPeople: true, picked: {} });
    },
    onPickPerson(e) {
      const id = e.currentTarget.dataset.id;
      const picked = Object.assign({}, this.data.picked);
      if (picked[id]) delete picked[id]; else picked[id] = true;
      this.setData({ picked: picked, allPeople: Object.keys(picked).length === 0 });
    },

    onExport() {
      const d = this.data;
      if (d.exporting) return;
      const y = d.year;
      const m = d.month;
      const isHours = d.kind === 'hours';
      const name = (isHours ? '工时表_' : '工单台账_') + y + '年' + m + '月.xlsx';
      // 本地文件名用英文数字，转发时再用中文名
      const path = wx.env.USER_DATA_PATH + '/' + (isHours ? 'hours_' : 'orders_') + y + '_' + pad2(m) + '.xlsx';
      const ids = d.allPeople ? [] : Object.keys(d.picked).map(Number);
      const last = new Date(y, m, 0).getDate();
      const opts = { silent: true, filePath: path, timeout: 60000 };
      const task = isHours
        ? api.assistant.exportHours(y, m, ids, opts)
        : api.assistant.exportOrders(y + '-' + pad2(m) + '-01', y + '-' + pad2(m) + '-' + pad2(last), opts);
      this.setData({ exporting: true, exportError: '' });
      task.then((p) => {
        let sizeText = '';
        try {
          const size = wx.getFileSystemManager().statSync(p || path).size;
          sizeText = size >= 1048576 ? (size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(size / 1024)) + ' KB';
        } catch (err) { /* 拿不到大小就不写 */ }
        this.setData({ exporting: false, sheet: 'done', file: { path: p || path, name: name, sizeText: sizeText } });
      }).catch((err) => {
        this.setData({ exporting: false, exportError: (err && err.message) || '没有生成成功，请再试一次' });
      });
    },

    onOpenFile() {
      const f = this.data.file;
      if (!f) return;
      wx.openDocument({
        filePath: f.path, fileType: 'xlsx', showMenu: true,
        fail: () => wx.showToast({ title: '这台手机打不开，可以发到微信再看', icon: 'none' })
      });
    },

    onShareFile() {
      const f = this.data.file;
      if (!f) return;
      if (!wx.shareFileMessage) {
        wx.showToast({ title: '微信版本太旧，请先「打开看看」，再点右上角转发', icon: 'none' });
        return;
      }
      wx.shareFileMessage({
        filePath: f.path, fileName: f.name,
        fail: (err) => {
          if (err && /cancel/.test(err.errMsg || '')) return;
          wx.showToast({ title: '没有发出去，请再试一次', icon: 'none' });
        }
      });
    },
    noop() {}
  }
});
