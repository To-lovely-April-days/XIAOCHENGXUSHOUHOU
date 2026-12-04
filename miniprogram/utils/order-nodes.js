/**
 * v2.13 / v2.14 每张单写出走到哪一步（销售首页、客户详情的报修记录共用）。
 * nodesOf(order) → [{ i, d, a, t, cur }]：d 是圆点颜色，a 是文字，t 是时间，cur 表示现在这一步。
 */
const format = require('./format.js');
const enums = require('./enums.js');

/** 节点时间：今天写「今天 09:10」，别的写「12-03 09:10」 */
function nodeTime(v) {
  const t = format.parseTime(v);
  if (!t) return '';
  const p = (n) => (n < 10 ? '0' + n : '' + n);
  return (format.isToday(t) ? '今天 ' : p(t.getMonth() + 1) + '-' + p(t.getDate()) + ' ') + format.formatHm(t);
}

/**
 * v2.13 每张单写出走到哪一步：设备 → 认领 → 到场 → 现在这一步（蓝字）。
 * d 是圆点颜色：k 黑 / b 蓝 / gn 绿 / v 紫 / a 橙 / r 红
 */
function nodesOf(o) {
  const rows = [];
  if (o.deviceText) rows.push({ d: 'k', a: o.deviceText });
  const who = (o.assignee && o.assignee.name) || '';
  if (o.status === 'Pending') {
    rows.push({ d: o.urgency === 'Urgent' ? 'r' : 'b', a: '发布，等人认领', t: nodeTime(o.createdAt), cur: true });
  } else {
    if (o.claimedAt) rows.push({ d: 'gn', a: who ? who + '认领' : '已认领', t: nodeTime(o.claimedAt) });
    else if (who) rows.push({ d: 'gn', a: who + '负责' });
    if (o.serviceType === 'Onsite' && o.lastArriveTime && o.status !== 'Accepted') rows.push({ d: 'gn', a: '到场', t: nodeTime(o.lastArriveTime) });
    const holdText = enums.holdTextOf(o);
    switch (o.status) {
      case 'Accepted':
        rows.push({ d: 'b', a: o.factoryText || (o.appointmentTime ? '预约 ' + format.formatDateTimeShort(o.appointmentTime) : '待预约'), cur: true });
        break;
      case 'InProgress':
        rows.push({ d: 'b', a: o.factoryText || (o.serviceType === 'Onsite' ? '处理中' : enums.label(enums.SERVICE_TYPE, o.serviceType) + '处理中'), cur: true });
        break;
      case 'OnHold':
        rows.push({ d: 'a', a: '暂停' + (holdText ? ' · ' + holdText : '搁置中'), cur: true });
        break;
      case 'Submitted':
        rows.push({ d: 'v', a: '提交完工，等验收', t: nodeTime(o.submittedAt), cur: true });
        break;
      case 'Closed':
        rows.push({ d: 'gn', a: '主管验收闭环', t: nodeTime(o.closedAt) });
        break;
      default:
        break;
    }
  }
  return rows.map((r, i) => Object.assign({ i: i }, r));
}

module.exports = { nodesOf, nodeTime };
