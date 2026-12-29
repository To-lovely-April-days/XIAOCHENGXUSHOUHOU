/* 售后主管 · 教程（一）：指派和改派、审批、审批改资料和删除、定价、验收、确认收费、补卡和审批补卡申请、统计、建安装调试单 */

/* 1 指派和改派 */
var SUP_SH0 = { cur: 0, pick: 0, ast: [] };
GUIDE.flow('assign', '指派和改派', '把单交给工程师', [
  { title: '在首页「待处理」里找到待指派的单',
    desc: '首页往下是「待处理」，按类型分好了组。最上面的「待指派」是没人认领的单：紧急的单一发布就会出现，普通的单超过 2 小时没人接也会出现。',
    ops: [S('sup-home'), W(1600), R('gh-待指派'), W(900)] },
  { title: '点右边的「指派」',
    desc: '从底部弹出工程师名单。每个人名字下面写着他手上有几张单、今天在哪个城市，方便你挑一个有空的。',
    ops: [S('sup-home'), W(500), P('go-assign'), X({ sheet: SUP_SH0 }), W(1500)] },
  { title: '点一下要指派的人；需要帮手就点别人右边的「协助」',
    desc: '点整行是选负责人（只能选一个）。别人那一行右边的「协助」可以点亮，最多 5 个协助人：协助人能看这张单、能在现场打卡，工时算他自己的。',
    ops: [S('sup-home', { sheet: SUP_SH0 }), W(600), P('eng-3'), X({ sheet: { cur: 0, pick: 3, ast: [] } }), W(1000), P('ast-5'), X({ sheet: { cur: 0, pick: 3, ast: [5] } }), W(1200)] },
  { title: '点最下面的「指派给 吴涛（协助 1 人）」',
    desc: '指派后工单变成「待启动」，吴涛和罗毅都会收到提醒。首页这一行变成灰点，写着「已指派给 吴涛」，右边的按钮变成「改派」。',
    ops: [S('sup-home', { sheet: { cur: 0, pick: 3, ast: [5] } }), W(500), P('as-ok'), X({ sheet: null, toast: ['loading', '指派中'] }), W(700),
      X({ toast: ['none', '已指派给 吴涛'], assigned: '吴涛' }), W(1500), X({ toast: null }), W(600)] },
  { title: '指派错了：点「改派」，换一个人',
    desc: '名单里原来那个人标着「当前处理人」，原来的协助人还亮着。点另一个人，再点最下面的按钮就换过去了。',
    ops: [S('sup-home', { assigned: '吴涛' }), W(700), P('go-assign'), X({ sheet: { cur: 3, pick: 0, ast: [5] } }), W(1300), P('eng-2'), X({ sheet: { cur: 3, pick: 2, ast: [5] } }), W(1100),
      P('as-ok'), X({ sheet: null, toast: ['loading', '指派中'] }), W(700), X({ toast: ['none', '已指派给 郑凯'], assigned: '郑凯' }), W(1500), X({ toast: null })] },
  { title: '已经在处理的单，进工单点底部的「改派」',
    desc: '首页那一行的「改派」只在刚指派完时有。以后要换人：打开这张工单，「待启动」「处理中」「暂停搁置」的单底部都有「改派」，弹出来的是同一个名单。原来那个人的打卡和工时会保留。',
    ops: [S('sup-d-assign'), W(1500), P('btn-reassign'), X({ sheet: { cur: 2, pick: 0, ast: [5] } }), W(2000)] },
  { title: '自己分公司忙不过来：点开「其他分公司的工程师」',
    desc: '公司有几个分公司时，名单里默认只有自己分公司的人，最下面多一行「其他分公司的工程师」。点开就能把单派给别的分公司的人，或者点「协助」请他来帮忙，名字旁边标着他是哪个分公司的。他照常接单、打卡，工时算在他自己的分公司；他的主管只能看这张单、不能操作，审批和验收还是你来。公司只有一个分公司时没有这一行。',
    ops: [S('sup-d-assign'), W(900), P('btn-reassign'), X({ sheet: { cur: 2, pick: 0, ast: [], other: 'closed' } }), W(1500), P('as-other'), X({ sheet: { cur: 2, pick: 0, ast: [], other: 'open' } }), W(1500),
      P('ast-11'), X({ sheet: { cur: 2, pick: 0, ast: [11], other: 'open' } }), W(2200)] }
]);

/* 2 审批暂停和协助人 */
GUIDE.flow('requests', '审批暂停和协助人', '工程师的申请', [
  { title: '有人申请时，顶部会滑下通知卡片',
    desc: '工程师申请暂停、申请加协助人，你打开小程序时页面顶上会滑下来一张卡片（最多晚半分钟）。这种卡片不会自己消失，一直等你处理。',
    ops: [S('sup-home'), W(900), X({ cards: ['hold', 'ast'] }), W(2200)] },
  { title: '点一下卡片，展开看内容',
    desc: '展开后能看到是谁申请的、原因是什么、哪个客户的单。下面有三个按钮：「驳回」「同意」「看工单」。只有一张卡片时会自动展开。',
    ops: [S('sup-home', { cards: ['hold', 'ast'] }), W(700), P('card-hold'), X({ cardOpen: 'hold' }), W(2000)] },
  { title: '点「同意」，再点一次确认',
    desc: '同意暂停后，这张工单进入「暂停搁置」，暂停期间不能打卡、不能提交完工。卡片会变成绿色的「已同意」，几秒后自己收起；首页「申请」里那一条也没了。',
    ops: [S('sup-home', { cards: ['hold', 'ast'], cardOpen: 'hold' }), W(600), P('card-yes'), X({ modal: 'approve' }), W(1500), P('modal-ok'),
      X({ modal: null, cardBusy: 'hold', toast: ['loading', '提交中'] }), W(800), X({ toast: null, cardBusy: null, cardOpen: null, cards: ['ok', 'ast'], holdDone: true }), W(2000)] },
  { title: '卡片关掉了也没关系：首页「待处理」的「申请」里一直有',
    desc: '点了卡片右上角的叉，这条申请以后不再弹，但首页「待处理」的「申请」组里一直留着，直到你处理。点右边的「审批」进这张工单。',
    ops: [S('sup-home', { holdDone: true }), W(800), R('row-ast'), W(1100), P('go-ast'), S('sup-d-req'), W(900)] },
  { title: '在工单里批：点「驳回」可以写一句回复',
    desc: '工单上方有一张黄色的申请卡片，写着谁申请、申请什么。同意就点「同意」；不同意点「驳回」，可以写一句回复（选填），工程师会看到。',
    ops: [S('sup-d-req'), W(600), R('notice'), W(1200), P('req-no'), X({ modal: 'reject' }), W(900), T('reply', '罗毅明天有安装，我让吴涛过去'), W(700), P('modal-ok'),
      X({ modal: null, toast: ['loading', '提交中'] }), W(700), X({ toast: ['ok', '已驳回'], rejected: true }), W(1500), X({ toast: null })] }
]);

/* 2b 修改设备资料、删除工单的审批（v2.29 / v2.30） */
GUIDE.flow('changes', '审批改资料和删除', '修改设备资料、删除工单', [
  { title: '首页「待处理」的「申请」里，点「审批」',
    desc: '有人申请修改设备资料或者删除工单，都在「申请」这一组，右边的小标签写着是哪一种。点「审批」进这张工单。',
    ops: [S('sup-home', { dev: true, del: true }), W(700), R('row-del'), W(1800), P('go-dev'), S('sup-d-dev'), W(600), R('notice'), W(1200)] },
  { title: '改设备资料：看清楚把什么改成什么，点「同意」',
    desc: '黄色卡片里写着谁申请、为什么，下面一行一行列出「原来 → 改成」。没问题就点「同意」，再确认一次。',
    ops: [S('sup-d-dev'), W(500), R('notice'), W(1600), P('req-yes'), X({ modal: 'approve' }), W(2000), P('modal-ok'), X({ modal: null, toast: ['loading', '提交中'] }), W(700),
      X({ st: 'ok', toast: ['ok', '已同意'] }), W(1200), X({ toast: null }), W(600)] },
  { title: '同意后资料马上变，谁改的都有记录',
    desc: '「信息」里的「设备资料」已经是新的，「进度」里也留了一条「原来 → 改成」。申请人会收到提醒。',
    ops: [S('sup-d-dev', { st: 'ok' }), R('tab-info'), W(500), P('tab-info'), X({ tab: 'info' }), W(600), R('dev-last'), W(2200)] },
  { title: '不该改的：点「驳回」，可以写一句原因',
    desc: '原因选填，写了申请人能看到。驳回以后资料保持原样。',
    ops: [S('sup-d-dev'), R('notice'), W(600), P('req-no'), X({ modal: 'reject' }), W(900), T('reply', '合同上就是这个编号，先别改'), W(600), P('modal-ok'), X({ modal: null, toast: ['loading', '提交中'] }), W(700),
      X({ st: 'no', toast: ['ok', '已驳回'] }), W(1200), X({ toast: null }), R('tab-info'), W(1200)] },
  { title: '你自己要改：点「修改资料」，不用申请',
    desc: '售后主管可以直接改。在「信息」里找到「设备资料」，点「修改资料」，改好点「保存」就生效。已经闭环或作废的单不能改。',
    ops: [S('sup-d-dev', { st: 'self', tab: 'info' }), R('dev-edit'), W(700), P('dev-edit'), X({ sheet: 'dev' }), W(1000), T('dvSn', 'HTP6-24090260'), W(500), P('dv-ok'), X({ toast: ['loading', '提交中'] }), W(700),
      X({ sheet: null, st: 'self-ok', toast: ['ok', '已修改'] }), W(1200), X({ toast: null }), R('dev-last'), W(1300)] },
  { title: '删除工单的申请：看清楚原因，再点「同意删除」',
    desc: '售后同事建的单已经走下去了还想删，由你来批；销售建的单归销售主管批。同意后工单马上删掉，所有人都看不到，它的打卡工时和收费也不再算进统计，小程序和电脑后台里都没有恢复的按钮。不该删就点「驳回」。',
    ops: [S('sup-d-del'), W(600), R('notice'), W(1500), P('req-yes'), X({ modal: 'approve' }), W(2400), P('modal-ok'), X({ modal: null, toast: ['loading', '提交中'] }), W(700), X({ toast: ['ok', '已删除'] }), W(1100),
      S('sup-home', {}), W(1200)] },
  { title: '你也可以直接删售后建的单',
    desc: '打开工单拉到最下面，点「删除工单」。已经走下去的单要写原因，还没开始处理的不用写。有人正在现场计时的时候删不了，要先离场打卡；已经闭环的单不能删。',
    ops: [S('sup-d-del', { st: 'self' }), W(700), R('del-btn'), W(1000), P('del-btn'), X({ modal: 'delete' }), W(2200)] },
  { title: '一直没处理，每 3 天会再提醒你一次',
    desc: '一条申请满 3 天没处理，系统会再提醒你，之后每 3 天一次，直到你同意或驳回。暂停、协助人、升级服务方式的申请，等你确认的收费，等你验收的工单，都是这样。',
    ops: [S('sup-home', { dev: true, del: true }), W(700), R('row-del'), W(2600)] }
]);

/* 3 定价 */
GUIDE.flow('price', '定价', '给工单定服务价格', [
  { title: '销售提了价格建议：首页「价格建议」点「定价」',
    desc: '建单时不填价格，价格由你来定。销售可以提一个建议价，提了之后首页「待处理」里会多一条「价格建议」。点右边的「定价」进这张工单。',
    ops: [S('sup-home'), W(900), R('row-price'), W(1300), P('go-price'), S('sup-d-price'), W(900)] },
  { title: '看工单头部的「服务价格」',
    desc: '还没定价时这里是红字「未定价」，旁边有「定价」两个字可以点。下面黄色那一条是销售的建议和备注。价格只有销售和主管看得到，工程师看不到。',
    ops: [S('sup-d-price'), W(800), R('suggest'), W(2200)] },
  { title: '点「去定价」，再点「采用建议」',
    desc: '弹出定价面板。同意销售的建议就点「采用建议」，金额自动填好；不同意就自己输入。保内免费的单填 0。',
    ops: [S('sup-d-price'), W(500), R('suggest'), P('suggest'), X({ sheet: 'set' }), W(1400), P('adopt'), X({ amount: '2400' }), W(1300)] },
  { title: '点「确定」保存',
    desc: '保存后头部的价格变成「¥2,400」，黄色的建议条消失，进度里多一条「定价」的记录。',
    ops: [S('sup-d-price', { sheet: 'set', amount: '2400' }), W(600), P('sheet-ok'), X({ sheet: null, toast: ['loading', '保存中'] }), W(700),
      X({ toast: ['ok', '价格已保存'], priced: true }), W(1400), X({ toast: null }), R('price'), W(900)] },
  { title: '没有建议、或者以后要改：点「服务价格」旁边的字',
    desc: '销售没提建议的单，直接点「服务价格」旁边的「定价」输入金额。定过价的单这里变成「改价」，点进去可以改。注意：没定价的单不能闭环。',
    ops: [S('sup-d-price', { priced: true }), W(900), P('price-link'), X({ sheet: 'edit', amount: '2400' }), W(2200)] }
]);

/* 4 验收和闭环 */
GUIDE.flow('accept', '验收和闭环', '看完工资料，闭环或退回', [
  { title: '首页「待验收」点「查看」',
    desc: '工程师提交完工后，工单变成「待验收」，出现在首页「待处理」的「待验收」里。点「查看」进这张工单。',
    ops: [S('sup-home'), W(1000), P('go-accept'), S('sup-d-accept'), W(1000)] },
  { title: '在「进度」里看每日工作、登记表和打卡记录',
    desc: '「进度」里从上到下：工程师每天写的工作内容、客户签字的现场维修登记表（绿色对勾表示已上传，点文件可以打开看）、每次到场离场的时间和工时。',
    ops: [S('sup-d-accept'), W(700), R('tab-progress'), W(1500), R('form'), W(2000)] },
  { title: '点「信息」，看完工信息',
    desc: '「信息」最下面的「完工信息」是工程师提交时填的：故障原因、解决措施、换了什么备件、设备现在运行是否正常。',
    ops: [S('sup-d-accept'), W(500), P('tab-info'), X({ tab: 'info' }), W(900), R('completion'), W(2200)] },
  { title: '点「附件资料」，看照片',
    desc: '「流程资料」里是打卡照片和完工时上传的处理照片（维修前、维修后），点一行可以放大看。',
    ops: [S('sup-d-accept', { tab: 'info' }), W(500), P('tab-files'), X({ tab: 'files' }), W(900), R('flow-files'), W(2000)] },
  { title: '资料没问题：点底部的「确认闭环」',
    desc: '弹出的面板上会再给你看一眼价格、工时和处理人。备注是选填的，可以自己写，也可以点下面的常用语，会显示在工单进度里。',
    ops: [S('sup-d-accept', { tab: 'files' }), W(600), P('btn-close'), X({ sheet: true }), W(1500), P('phrase-0'), X({ note: '资料齐全' }), W(700), P('phrase-1'), X({ note: '资料齐全，客户已签字确认' }), W(1200)] },
  { title: '点「确认闭环」',
    desc: '闭环后这张单就结束了，不能再修改，建单的销售会收到通知。提示：有缺卡没补、或者还没定价的单不能闭环，要先补卡、先定价。',
    ops: [S('sup-d-accept', { sheet: true, note: '资料齐全，客户已签字确认' }), W(600), P('sheet-ok'), X({ sheet: null, toast: ['loading', '提交中'] }), W(700),
      X({ toast: ['ok', '已闭环'], done: 'closed' }), W(1500), X({ toast: null }), W(800)] },
  { title: '资料不行：点「退回处理中」，写清楚原因',
    desc: '照片不全、登记表没签字这类情况，点底部左边的「退回处理中」，必须写退回原因。工单回到「处理中」，工程师补好后重新提交。',
    ops: [S('sup-d-accept'), W(800), P('btn-reject'), X({ modal: 'reject' }), W(900), T('why', '维修后的照片没拍到铭牌，请补一张'), W(700), P('modal-ok'),
      X({ modal: null, toast: ['loading', '提交中'] }), W(700), X({ toast: ['ok', '已退回处理中'], done: 'rejected' }), W(1500), X({ toast: null }), W(600)] }
]);

/* 5 确认收费 */
GUIDE.flow('charge', '确认收费', '收费流程的最后一步', [
  { title: '首页「收费确认」点「确认」',
    desc: '要收费的单会走四步：工程师判断要收费 → 销售报价 → 销售总监审核 → 你确认。走到你这一步时，首页「待处理」里会出现「收费确认」。',
    ops: [S('sup-home'), W(900), R('row-charge'), W(1300), P('go-charge'), S('sup-d-charge'), W(900)] },
  { title: '看工单里的「收费确认」卡片',
    desc: '卡片上写着收费金额、客户付没付款、谁报的价，下面是每一步谁在什么时候处理的。轮到你时，最下面有「去确认」按钮。在你确认之前，工程师不能到场打卡和提交完工。',
    ops: [S('sup-d-charge'), W(700), R('charge-go'), W(2500)] },
  { title: '点「去确认」，核对金额和原因',
    desc: '面板里再核对一遍：金额、付款情况、收费原因、销售和销售总监的意见。备注选填，比如写一句备件情况。',
    ops: [S('sup-d-charge'), W(400), R('charge-go'), P('charge-go'), X({ sheet: true }), W(1500), T('memo', '备件已到库，可以安排'), W(900)] },
  { title: '点「确认」',
    desc: '确认后，这张单自动回到工程师手上继续处理，服务价格直接记为这个金额，不用再另外定价。',
    ops: [S('sup-d-charge', { sheet: true, memo: '备件已到库，可以安排' }), W(600), P('sheet-ok'), X({ sheet: null, toast: ['loading', '提交中'] }), W(700),
      X({ toast: ['ok', '已确认'], done: true }), W(1400), X({ toast: null }), R('charge'), W(1500)] },
  { title: '金额不对：点「退回」，要先写原因',
    desc: '不同意就在备注里写清楚原因，再点左边的「退回」。没写原因点退回，会提示「退回请写明原因」。',
    ops: [S('sup-d-charge', { sheet: true }), W(1000), P('sheet-back'), X({ toast: ['none', '退回请写明原因'] }), W(1800), X({ toast: null })] }
]);

/* 6 打卡异常和补卡 */
GUIDE.flow('punch', '打卡异常和补卡', '缺离场卡、补卡申请、距离异常', [
  { title: '首页「打卡异常」里看有哪些异常',
    desc: '两种异常：「缺离场卡」是工程师到场打了卡、走的时候忘了打，那天不计工时；「打卡距离异常」是打卡位置离客户超过 1 公里。',
    ops: [S('sup-home'), W(900), R('row-dist'), W(2300)] },
  { title: '点缺离场卡那一条，进工单',
    desc: '点右边的「去补录」，就进这张工单（直接点左边的文字也一样）。',
    ops: [S('sup-home'), W(300), R('row-dist'), P('go-miss'), S('sup-d-punch'), W(900)] },
  { title: '工单里的缺卡卡片：点「补录」',
    desc: '卡片上画着一条没走完的线：左边是到场时间，右边离场是红色的「--:--」。点右边的「补录」。补之前先打电话跟工程师确认他大概几点走的。',
    ops: [S('sup-d-punch'), W(600), R('miss'), W(1600), P('supp-open'), X({ supp: true }), W(1200)] },
  { title: '选离场时间',
    desc: '点「离场时间」，滚到工程师实际离开的时间，点「确定」。离场时间必须晚于到场时间，而且是同一天。',
    ops: [S('sup-d-punch', { supp: true }), W(500), R('miss'), P('supp-time'), X({ picker: [9, 12] }), W(1000), P('pk-next'), X({ picker: [13, 12] }), W(350), X({ picker: [18, 12] }), W(500), X({ picker: [18, 20] }), W(900),
      P('pk-ok'), X({ picker: null, suppTime: '18:20' }), W(900)] },
  { title: '写补录原因，点「保存补录」',
    desc: '原因必填，写清楚为什么缺卡、时间是怎么确认的。保存后系统重新计算那天的工时，并记下是谁补的、什么时候补的，导出时会单独标出来。',
    ops: [S('sup-d-punch', { supp: true, suppTime: '18:20' }), W(400), R('miss'), T('reason', '手机没电，电话确认约 18:20 离场'), W(700), P('supp-save'), X({ toast: ['loading', '保存中'] }), W(700),
      X({ toast: ['ok', '补录成功'], fixed: true, supp: false }), W(1500), X({ toast: null }), W(600)] },
  { title: '工程师自己申请了补卡：在「申请」里点「审批」',
    desc: '工程师也可以自己在工单里填离场时间和原因，申请补卡。他申请了，这次缺卡就不列在「打卡异常」里，而是出现在上面的「申请」里，写着要补成几点、什么原因。点右边的「审批」进这张工单。',
    ops: [S('sup-home', { sup: true }), W(900), R('row-supp'), W(2000), P('go-supp'), S('sup-d-supp'), W(900)] },
  { title: '核对时间和原因，点「同意」',
    desc: '缺卡卡片下面有一张黄色的「补卡申请」，写着哪次到场、要补成几点、什么原因，拿不准就先打电话问一下。点「同意」，再确认一次：离场卡按申请的时间补上，那天的工时重新计算。补上的卡仍然标成补录，原因后面带着「（某某 申请）」，导出时单独标出来。',
    ops: [S('sup-d-supp'), W(600), R('miss'), W(1500), R('notice'), W(1300), P('req-yes'), X({ modal: 'approve' }), W(1700), P('modal-ok'),
      X({ modal: null, toast: ['loading', '提交中'] }), W(700), X({ toast: ['ok', '已同意'], st: 'ok' }), W(1500), X({ toast: null }), W(600)] },
  { title: '时间对不上：点「驳回」，写一句原因',
    desc: '驳回后保持缺卡，原因选填，写了工程师能看到，他可以改好再申请。你也可以不理这条申请，直接点缺卡卡片上的「补录」自己填，那条申请会自动撤销。申请满 3 天没处理，系统会再提醒你；有缺卡的工单不能闭环。',
    ops: [S('sup-d-supp'), W(600), R('notice'), W(1000), P('req-no'), X({ modal: 'reject' }), W(900), T('reply', '客户说 16 点就走了，核对后再提'), W(700), P('modal-ok'),
      X({ modal: null, toast: ['loading', '提交中'] }), W(700), X({ toast: ['ok', '已驳回'], st: 'no' }), W(1500), X({ toast: null })] },
  { title: '距离异常：点照片放大看',
    desc: '距离异常只是提醒，不会拦着工程师打卡。卡片上直接摆着那次打卡的照片，左上角是离客户多远。点照片放大，看看是不是真的在客户现场，再决定要不要找工程师问。',
    ops: [S('sup-d-punch', { fixed: true }), W(700), R('dist'), W(1500), P('dist-photo'), W(1200)] }
]);

/* 7 看统计 */
GUIDE.flow('stats', '看统计', '工单和工时，按月看', [
  { title: '点底部的「统计」',
    desc: '默认是这个月的「概览」：新建了多少单、闭环了多少、平均几天闭环、现场工时合计，每个数字旁边写着和上个月比怎么样。下面是每周新工单和三种服务方式各多少。',
    ops: [S('sup-home'), W(900), P('tab-extra'), S('sup-stats'), W(2500)] },
  { title: '点月份旁边的箭头，看上个月',
    desc: '左箭头往前翻一个月，右箭头往后翻；已经是这个月时右箭头是灰的。',
    ops: [S('sup-stats'), W(700), P('mo-prev'), X({ prev: true }), W(2200), P('mo-next'), X({ prev: false }), W(900)] },
  { title: '点「人员」，看每个工程师',
    desc: '每个工程师一张卡片：这个月接了几张单、现场工时多少小时，其中闭环几张、还在进行中几张、出差几天。',
    ops: [S('sup-stats'), W(500), P('st-people'), X({ tab: 'people' }), W(2500)] },
  { title: '点「客户」，看谁报修最多',
    desc: '上面是这个月有多少家客户报修、几家是新客户、几家报修了两次以上；下面按报修次数从多到少排。同一家客户反复报修的要留意。',
    ops: [S('sup-stats', { tab: 'people' }), W(500), P('st-customers'), X({ tab: 'customers' }), W(2500)] },
  { title: '点「收费」，看这个月的收费情况',
    desc: '最上面是已定价的收费合计，下面是收费的、保内免费的、还没定价的各几张，再往下是每一张单。点某一张可以直接打开工单。更细的报表和导出在电脑后台。',
    ops: [S('sup-stats', { tab: 'customers' }), W(500), P('st-charge'), X({ tab: 'charge' }), W(2500)] }
]);

/* 8 替工程师建安装调试单 */
var SUP_NEW1 = { kind: 'Install', customerName: '昆山朗科新能源有限公司', contactName: '顾工', contactPhone: '13800002617', addr: true };
var SUP_NEW2 = { kind: 'Install', customerName: '昆山朗科新能源有限公司', contactName: '顾工', contactPhone: '13800002617', addr: true, projectNo: 'HT-2026-118', sat: 'no' };
GUIDE.flow('new', '替工程师建安装调试单', '新设备上门安装', [
  { title: '点底部中间的「新建」',
    desc: '打开新建工单的页面，默认是「维修工单」。维修工单提交后进工单大厅等人认领；安装调试单不一样，由你直接指定工程师。',
    ops: [S('sup-home'), W(900), P('tab-create'), S('sup-new'), W(1500)] },
  { title: '点上面的「安装调试」',
    desc: '安装调试是去客户现场装新设备，不收费。切过来之后，不用填来源、故障这些，多了「负责工程师」一项。最下面一直写着还差哪几项没填。',
    ops: [S('sup-new'), W(600), P('kind-install'), X({ kind: 'Install' }), W(2000)] },
  { title: '填客户单位、联系人、电话，在地图上选客户地址',
    desc: '地址要点进去在地图上选点，不能手打：工程师到场打卡时要用这个位置算距离。',
    ops: [S('sup-new', { kind: 'Install' }), W(500), T('customerName', '昆山朗科新能源有限公司'), T('contactName', '顾工'), T('contactPhone', '13800002617'), W(400), P('addr'), X({ addr: true }), W(1300)] },
  { title: '填项目编号，选是否已完成 SAT',
    desc: '项目编号必填。设备可以不填，也可以一台一台加。新设备还没验收的，「是否已完成 SAT」选「未完成」。',
    ops: [S('sup-new', SUP_NEW1), W(400), T('projectNo', 'HT-2026-118'), W(500), P('sat-no'), X({ sat: 'no' }), W(1300)] },
  { title: '点「负责工程师」，选一个人',
    desc: '名单里每个人后面写着他手上的单和今天在哪。滚到要选的人，点「确定」。',
    ops: [S('sup-new', SUP_NEW2), W(400), P('eng'), X({ picker: 0 }), W(1100), P('pk-next'), X({ picker: 2 }), W(350), X({ picker: 4 }), W(1000), P('pk-ok'), X({ picker: null, eng: 4 }), W(1200)] },
  { title: '点「创建安装调试工单」',
    desc: '必填项都填好后，底部的按钮变成蓝色。建好的单不进大厅，直接是「待启动」，由罗毅负责。',
    ops: [S('sup-new', Object.assign({}, SUP_NEW2, { eng: 4 })), W(700), P('submit'), X({ submitting: true, toast: ['loading', '提交中'] }), W(800),
      X({ toast: ['none', '已建单，直接进入待启动'] }), W(1300)] },
  { title: '自动打开这张新工单',
    desc: '工单已经在罗毅名下。他到现场调试完，上传客户签字的验收报告并提交完工，再由你验收闭环。要换人，点底部的「改派」。',
    ops: [S('sup-d-install'), W(2500)] }
]);
