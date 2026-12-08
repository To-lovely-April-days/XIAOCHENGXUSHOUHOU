/* 售后工程师 · 教程（二）：上门打卡、写每日工作、提交完工、看我的工时 */
GUIDE.flow('punch', '上门打卡', '预约、到场、离场', [
  { title: '认领后，首页最上面就是这张单', who: '你', desc: '认领完回到首页，最上面的卡片写着「下一单」和客户地址。点中间那排小竖条可以展开四步：认领、到场打卡、现场处理、提交完工。点卡片上的客户名进入工单详情。',
    ops: [S('eng2-home', { ph: 'next0' }), W(1300), P('prow'), X({ open: true }), W(1700), P('card'), S('eng2-detail', { ph: 'acc0' }), W(700)] },
  { title: '和客户约好时间，点「设置预约」', who: '你', desc: '在工单详情最下面点「设置预约」，选日期和时间（会弹出微信的滚轮），再点「确定」。约的时间不能早于现在。设好以后，首页和工单进度里都会显示「预约 今天 14:00」，销售和主管也看得到。',
    ops: [S('eng2-detail', { ph: 'acc0' }), W(700), P('btn-appoint'), X({ appt: true, date: '2026-12-09', time: '10:00' }), W(900),
      P('appt-date'), X({ pick: 'date', pv: 0 }), W(700), X({ pv: 1 }), W(700), P('pk-ok'), X({ pick: '', date: '2026-12-08' }), W(500),
      P('appt-time'), X({ pick: 'time', pv: 0 }), W(700), X({ pv: 1 }), W(700), P('pk-ok'), X({ pick: '', time: '14:00' }), W(600),
      P('appt-ok'), X({ toast: 'loading:提交中' }), W(600), X({ appt: false, ph: 'acc1', toast: 'ok:预约已设置' }), W(1100), X({ toast: '' }), W(600)] },
  { title: '到了客户现场，点「到场打卡」', who: '你', desc: '人到了客户那里，在首页卡片上点蓝色的「到场打卡」（工单详情底部的「打卡」也一样）。旁边的「导航」可以直接打开地图，「电话」可以直接打给客户。',
    ops: [S('eng2-home', { ph: 'next1' }), W(1500), P('checkin'), S('eng2-checkin', { kind: 'Arrive' }), W(900)] },
  { title: '对着现场按中间的拍照键', who: '你', desc: '画面左上角会告诉你离客户多远、在不在范围内（1 公里以内算在范围内，超出也能打，但会标成距离异常，主管会看照片）。照片上自动带时间、地址和你的名字。按一下中间的蓝色圆键，拍照、定位、提交一次完成。只能现场拍，不能从相册选。',
    ops: [S('eng2-checkin', { kind: 'Arrive' }), W(1800), P('shutter'), X({ toast: 'loading:拍照中' }), W(500), X({ toast: 'loading:定位中' }), W(500),
      X({ toast: 'loading:上传照片' }), W(500), X({ toast: 'loading:提交打卡' }), W(500), X({ toast: 'none:到场打卡成功' }), W(1500),
      S('eng2-home', { ph: 'onsite', dur: '0 分' }), W(900)] },
  { title: '干完活要走了，点「离场打卡」，先写今天的工作', who: '你', desc: '到场以后首页会显示「你正在客户现场」，并且一直在计时。离开现场时点「离场打卡」。离场必须先写今天在这张单上做了什么：点「写今天的工作」，写完点「确定」。中途离开（比如去吃饭、去买配件）也要打离场卡，回来再打到场卡。',
    ops: [S('eng2-home', { ph: 'onsite', dur: '3 小时 26 分' }), W(1300), P('checkin'), S('eng2-checkin', { kind: 'Leave' }), W(1300),
      P('write'), X({ sheet: true }), W(600), T('wk', E2.work8), W(500), P('wk-ok'), X({ sheet: false, work: E2.work8 }), W(900)] },
  { title: '再按拍照键，离场打卡完成', who: '你', desc: '工作内容写好以后，拍照键才会变蓝。按下去，提示「离场打卡成功 · 计入 3:28」，这一段到场到离场的时间就算进工时了。如果忘了打离场卡，当天不计工时，只能请主管补录。',
    ops: [S('eng2-checkin', { kind: 'Leave', work: E2.work8 }), W(1100), P('shutter'), X({ toast: 'loading:拍照中' }), W(500), X({ toast: 'loading:定位中' }), W(500),
      X({ toast: 'loading:上传照片' }), W(500), X({ toast: 'loading:提交打卡' }), W(500), X({ toast: 'none:离场打卡成功 · 计入 3:28' }), W(1600),
      S('eng2-home', { ph: 'left' }), W(900)] },
  { title: '在工单的「打卡记录」里看工时', who: '你', desc: '点首页的卡片进入工单，再点「打卡记录」。上面写着现在在不在现场、累计现场工时、到过几次；下面每天一张卡，列出每次到场、离场的时间、离客户多远和打卡照片。',
    ops: [S('eng2-home', { ph: 'left' }), W(1100), P('card'), S('eng2-detail', { ph: 'left' }), W(900), P('tab-punch'), X({ tab: 'punch' }), W(700), R('day'), W(1800)] }
]);

GUIDE.flow('worklog', '写每日工作', '在工单详情里写、看', [
  { title: '从首页点进这张工单', who: '你', desc: '上门的那天，工作内容是在打离场卡时写的。没上门的日子（比如电话回访、远程处理、等配件），在工单详情里写。先在首页点这张工单。',
    ops: [S('eng2-home', { ph: 'd2' }), W(1400), P('row'), S('eng2-detail', { ph: 'd2' }), W(900)] },
  { title: '在「信息」里找到「每日工作」', who: '你', desc: '工单详情默认停在「信息」这一页，往下一点就是「每日工作」。昨天离场打卡时写的那条已经在里面了，标着「最新」。',
    ops: [S('eng2-detail', { ph: 'd2' }), W(700), R('work'), W(2200)] },
  { title: '点右上角「写今日工作」，写完点「保存」', who: '你', desc: '点「每日工作」右边的「写今日工作」，写今天在这张单上做了什么，点「保存」。每个人写自己的，一天一条。',
    ops: [S('eng2-detail', { ph: 'd2' }), R('work'), W(600), P('work-link'), X({ ws: true }), W(700), T('wl', E2.work9), W(500),
      P('ws-ok'), X({ toast: 'loading:保存中' }), W(600), X({ ws: false, saved: true, toast: 'ok:已保存' }), W(1100), X({ toast: '' }), W(500)] },
  { title: '保存后按天排好，点一下可以展开', who: '你', desc: '今天的排在最上面并且全部显示，之前的每天只留一行，点一下那一行就展开。销售和主管在工单的「进度」里也能看到这些内容。',
    ops: [S('eng2-detail', { ph: 'd2', saved: true, wl: E2.work9 }), R('work'), W(1500), P('wkd-1'), X({ open8: true }), W(1800)] },
  { title: '当天还可以改，过了当天就不能改了', who: '你', desc: '今天写过以后，右上角变成「修改今日工作」，点进去可以接着改。只能改当天的，昨天的就改不了了，所以当天写清楚。',
    ops: [S('eng2-detail', { ph: 'd2', saved: true, wl: E2.work9, open8: true }), R('work'), W(900), P('work-link'), X({ ws: true }), W(2200), P('ws-cancel'), X({ ws: false }), W(700)] }
]);

GUIDE.flow('complete', '提交完工', '填完工信息、传照片和登记表', [
  { title: '活干完了，在工单详情底部点「提交完工」', who: '你', desc: '只有「处理中」的工单能提交完工，而且要先打完离场卡。点工单详情最下面的「提交完工」（首页卡片上也有）。进去以后，按钮上面那行小字会告诉你还差哪几样没填。',
    ops: [S('eng2-detail', { ph: 'd2', saved: true, wl: E2.work9 }), W(1200), P('btn-complete'), S('eng2-complete', {}), W(1800)] },
  { title: '填故障原因、解决措施和更换的备件', who: '你', desc: '「现场确认的故障原因」和「解决措施」必填，写清楚是哪里坏了、怎么修的、怎么验证的。「更换备件」没有可以不填。',
    ops: [S('eng2-complete', {}), W(600), T('fc', E2.cause), W(300), T('so', E2.solution), W(300), T('pa', E2.parts), W(700)] },
  { title: '选设备现在的运行状况', who: '你', desc: '三选一：「正常」是设备恢复运行；「待观察」是已处理、要客户再运行几天确认；「未恢复」是这次没修好、要再安排。照实选。',
    ops: [S('eng2-complete', { fc: E2.cause, so: E2.solution, pa: E2.parts }), R('run-NotRecovered'), W(900), P('run-Normal'), X({ run: 'Normal' }), W(1300)] },
  { title: '上传维修前、维修后的照片', who: '你', desc: '维修前、维修后各至少 1 张。点「添加照片」，可以现拍，也可以从相册选之前拍好的。照片右下角出现蓝色对勾就是传好了。',
    ops: [S('eng2-complete', { fc: E2.cause, so: E2.solution, pa: E2.parts, run: 'Normal' }), R('add-a'), W(600),
      P('add-b'), X({ as: true }), W(700), P('as-1'), X({ as: false, b: 'up' }), W(800), X({ b: 'done' }), W(600),
      P('add-a'), X({ as: true }), W(700), P('as-1'), X({ as: false, a: 'up' }), W(800), X({ a: 'done' }), W(900)] },
  { title: '拍下客户签字的现场维修登记表', who: '你', desc: '上门的单必须有客户签字的《现场维修登记表》。黄色的提醒卡就是它，点里面的「添加照片」拍下签字那一页。传好后卡片变成绿色对勾，下面的小字变成「提交后工单进入待验收」。',
    ops: [S('eng2-complete', { fc: E2.cause, so: E2.solution, pa: E2.parts, run: 'Normal', b: 'done', a: 'done' }), R('form'), W(900),
      P('add-f'), X({ as: true }), W(700), P('as-0'), X({ as: false, f: 'up' }), W(800), X({ f: 'done' }), W(1300)] },
  { title: '点「提交完工」，再点「提交」', who: '你', desc: '必填的都齐了，底部按钮变成蓝色。点「提交完工」，确认框里点「提交」。提交后工单进入「待验收」，由售后主管确认后闭环。',
    ops: [S('eng2-complete', { fc: E2.cause, so: E2.solution, pa: E2.parts, run: 'Normal', b: 'done', a: 'done', f: 'done' }), R('form'), W(800),
      P('submit'), X({ modal: true }), W(1100), P('modal-ok'), X({ modal: false, toast: 'loading:提交中' }), W(700), X({ toast: 'none:已提交，等待主管验收' }), W(1500),
      S('eng2-detail', { ph: 'sub' }), W(900)] },
  { title: '回到工单，状态变成「待验收」', who: '你', desc: '总进度变成「待验收」，第四步写着「已提交完工，等主管验收」。「信息」里多了一张「完工信息」，是你刚才填的内容。主管要是觉得资料不够会退回，退回后工单回到「处理中」，补好再提交一次。',
    ops: [S('eng2-detail', { ph: 'sub' }), W(1800), R('done-card'), W(2000)] }
]);

GUIDE.flow('hours', '看我的工时', '按月看、每天的明细', [
  { title: '点底部的「工时」', who: '你', desc: '工时只算到场打卡到离场打卡之间的时间，路上的时间不算。点底部的「工时」打开。',
    ops: [S('eng2-home', { ph: 'idle22' }), W(1300), P('tab-hours'), S('eng2-hours', {}), W(900)] },
  { title: '最上面是这个月的合计，下面是月历', who: '你', desc: '左上角的大数字是本月现场工时。月历每一格是一天，格子里的数字是当天的工时（3:28 就是 3 小时 28 分），颜色越深工时越多。月历下面写着这个月出差几天、做了几张工单。',
    ops: [S('eng2-hours', {}), W(1500), R('legend'), W(2200)] },
  { title: '点哪一天，下面就显示哪一天的明细', who: '你', desc: '比如点 8 日：下面列出那天在哪张工单、几点到场几点离场、算了多少工时。点这一行可以直接打开那张工单。',
    ops: [S('eng2-hours', {}), W(700), P('d-8'), X({ sel: '2026-12-08' }), W(700), R('detail'), W(1900)] },
  { title: '一天到场好几次，会一段一段分开列', who: '你', desc: '比如 10 日中午离开过一次：上午一段、下午一段，各算各的，右上角是当天合计。',
    ops: [S('eng2-hours', { sel: '2026-12-08' }), W(600), P('d-10'), X({ sel: '2026-12-10' }), W(700), R('detail'), W(2000)] },
  { title: '右上角有红点的那天是缺卡', who: '你', desc: '15 日到场以后忘了打离场卡，格子右上角有个红点，点开写着「缺卡」，这一段不计工时。发现缺卡要尽快联系主管补录。',
    ops: [S('eng2-hours', { sel: '2026-12-10' }), W(600), P('d-15'), X({ sel: '2026-12-15' }), W(700), R('detail'), W(2200)] },
  { title: '橙色小点是主管补录过的日子', who: '你', desc: '11 日的离场时间是主管补录的，格子右上角是橙色小点，明细里写着补录的原因。补录以后工时就正常计算了。',
    ops: [S('eng2-hours', { sel: '2026-12-15' }), W(600), P('d-11'), X({ sel: '2026-12-11' }), W(700), R('detail'), W(2200)] },
  { title: '点右上角的箭头换月份', who: '你', desc: '月份左边的箭头看上个月，右边的箭头回到下个月（当前月份之后的不能点）。没有到场记录的月份就是一张空月历。',
    ops: [S('eng2-hours', { sel: '2026-12-11' }), W(700), P('prev'), X({ m: 11, sel: '' }), W(2000), P('next'), X({ m: 12, sel: '' }), W(1300)] }
]);
