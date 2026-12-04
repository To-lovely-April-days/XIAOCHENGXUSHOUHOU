/**
 * 工单状态标签（v2.6：淡色底 + 小图标）。
 * 属性：status {OrderStatus}，size {'md'|'sm'} 默认 md（高 24px），text 覆盖文案（可选）
 */
const enums = require('../../utils/enums.js');
const icons = require('../../utils/icons.js');

Component({
  options: { addGlobalClass: true },
  properties: {
    status: { type: String, value: '' },
    size: { type: String, value: 'md' },
    text: { type: String, value: '' }
  },
  data: { label: '', bg: '#F1F1F3', fg: '#5E5E63', src: '' },
  observers: {
    'status, text': function (status, text) {
      const s = enums.STATUS[status] || { label: status, bg: '#F1F1F3', fg: '#5E5E63' };
      this.setData({ label: text || s.label, bg: s.bg, fg: s.fg, src: s.icon ? icons.get(s.icon, s.fg) : '' });
    }
  }
});
