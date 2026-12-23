/* 售后工程师 · 教程（三）：自己新建工单、申请协助人 / 暂停 / 转交、收费确认、返厂维修。画面在 screens-3-more.js。 */
(function () {
  /* ---------- 自己新建工单：每一步开始时表单里已经填了什么 ---------- */
  var N2 = { urg: 0 };
  var N3 = Object.assign({}, N2, { customerName: '无锡瑞岑化工有限公司', contactName: '顾工', contactPhone: '13800002417', addr: true });
  var N4 = Object.assign({}, N3, { sales: true });
  var N5 = Object.assign({}, N4, { projectNo: 'HT-2025-0318', devName: '高压反应釜', devSn: 'HTR500-25031807', devModel: 'HTR-500', sat: 'yes' });
  var N6 = Object.assign({}, N5, { faultDate: '12月7日', period: '下午', symptom: '搅拌电机启动后跳闸，面板报 E11', customerTried: '断电重启两次', siteEnvironment: '通风橱内，380V 三相电' });

  GUIDE.flow('new', '自己新建工单', '客户直接找到你时', [
    { title: '点底部中间的「新建」', desc: '客户直接打电话找到你、或者你在现场发现了新问题，可以自己建一张工单。点底部中间黑色的「新建」。',
      ops: [S('eng-home'), W(1200), P('tab-create'), S('eng3-new', {}), W(900)] },
    { title: '先选类型：来源、问题、紧急程度、维修类型', desc: '最上面四排方格，点哪个选哪个。你建的单「工单来源」默认是「客户直联」。着急的选「紧急」。维修类型选「现场」的才需要上门拍照打卡。',
      ops: [S('eng3-new', {}), W(900), P('urg-0'), X({ urg: 0 }), W(700), R('svc-0'), W(900)] },
    { title: '填客户：单位、联系人、电话，再在地图上选地址', desc: '客户单位写全称。客户地址不是手打的：点「在地图上选点」，会打开微信的地图，搜到客户的位置点「确定」。现场工单必须选点，之后到场打卡要靠它算距离。',
      ops: [S('eng3-new', N2), T('customerName', N3.customerName), T('contactName', N3.contactName), T('contactPhone', N3.contactPhone), P('addr'),
        S('eng3-map', {}), W(1000), P('poi-0'), X({ sel: 0 }), W(600), P('map-ok'),
        S('eng3-new', Object.assign({}, N3)), R('addr'), W(900)] },
    { title: '「销售」一栏：选一位销售分享给他', desc: '这张单是哪位销售的客户，就点「选一位销售」，在弹出的名单里点他的名字。提交后他就能看到这张工单的详情和进度。选填，不选也能提交，以后在工单里还可以再分享。',
      ops: [S('eng3-new', N3), R('sales-open'), W(500), P('sales-open'), X({ salesOpen: true }), W(1100), P('sales-1'), X({ salesOpen: false, sales: true }), W(1000)] },
    { title: '填设备资料：项目编号、设备、是否已完成 SAT', desc: '项目编号必填。设备名称、编号（铭牌上的序列号）、型号照实填，一个项目有多台就点「添加设备」。「是否已完成 SAT」必须选一个。',
      ops: [S('eng3-new', N4), T('projectNo', N5.projectNo), T('devName', N5.devName), T('devSn', N5.devSn), T('devModel', N5.devModel), P('sat-1'), X({ sat: 'yes' }), W(900)] },
    { title: '填故障：什么时候坏的、什么现象、客户试过什么', desc: '发生时间选日期和时段。故障现象按客户的原话记，报了什么代码也写上。「客户已尝试的操作」和「现场环境条件」也是必填。页面最下面那行小字会一直告诉你还差哪几项。',
      ops: [S('eng3-new', N5), P('faultDate'), X({ faultDate: N6.faultDate }), W(500), P('period'), X({ period: N6.period }), W(500),
        T('symptom', N6.symptom), T('customerTried', N6.customerTried), T('siteEnvironment', N6.siteEnvironment), W(700)] },
    { title: '加附件，点「提交到工单大厅」', desc: '有设备照片、聊天截图就点「添加」传上来，没有可以不传。必填的都填好后，底部按钮变蓝，点「提交到工单大厅」。提交后这张单是「待认领」，放在大厅里：你想自己做就点「认领」，别的工程师也可以认领，主管也可以指派。',
      ops: [S('eng3-new', N6), R('add-Other'), W(500), P('add-Other'), X({ pick: true }), W(900), P('as-0'), X({ pick: false, media: 'up' }), W(900), X({ media: 'done' }), W(700),
        P('submit'), X({ toast: 'loading:提交中', submitting: true }), W(800), X({ toast: 'none:已发布到工单大厅' }), W(1000), S('eng3-new-done', {}), W(1500)] },
    { title: '安装调试的单：切到「安装调试」页签', desc: '去客户现场装新设备，在最上面切到「安装调试」。它不用填类型和故障，多了一栏「安装说明」，附件里多了「送货单」。最大的不同：点「创建安装调试工单」后直接归你负责、进入「待启动」，不进大厅，也不收费。',
      ops: [S('eng3-new', {}), W(700), P('kind-Install'), X({ kind: 'Install' }), W(1500), R('installNote'), W(1500), R('submit'), W(800)] }
  ]);

  /* ---------- 申请协助人、暂停、转交 ---------- */
  var HOLD_NOTE = '温控模块缺货，预计周四到', TR_NOTE = '明天起出差，后续由郑凯跟进';
  GUIDE.flow('help', '协助 · 暂停 · 转交', '一个人搞不定、要等、要换人', [
    { title: '要人帮忙：在「处理人员」里点「申请协助人」', desc: '打开你负责的工单，在「信息」页签往下滑到「处理人员」，点右上角的「申请协助人」。',
      ops: [S('eng3-help', {}), W(1000), R('people'), W(700), P('req-assistant'), X({ sheet: 'request' }), W(900)] },
    { title: '选一位同事，写一句说明，提交', desc: '在名单里点要请的同事（名字下面写着他手上有几张单），说明选填。点最下面的蓝色按钮提交。提交后要等主管审批，工单上方会多一条「协助人申请 · 等待主管审批」，没批之前可以点「撤回」。',
      ops: [S('eng3-help', { sheet: 'request' }), W(700), P('eng-2'), X({ pick: 2 }), W(500), T('asNote', '需要两人抬设备'), P('as-confirm'),
        X({ sheet: '', pick: 0, asNote: '', toast: 'none:已提交申请，等待主管审批', req: ['assist'] }), W(1300), X({ toast: '' }), R('notices'), W(1200)] },
    { title: '主管同意后，同事出现在「处理人员」里', who: '售后主管', desc: '主管在他那边点「同意」。之后「处理人员」里多了这位同事，标着「协助」。他能看到这张工单，也能在现场打卡，工时算他自己的。主管驳回的话，工单上方会写明驳回的原因。',
      ops: [S('eng3-help', { assist: true }), W(700), R('people'), W(1800)] },
    { title: '要等备件、等客户：点「更多」→「申请暂停」', desc: '工单一时做不下去（等备件、等客户安排停机等），点左下角的「更多」，再点「申请暂停」。',
      ops: [S('eng3-help', { assist: true }), W(800), P('btn-more'), X({ more: true }), W(1000), P('as-2'), X({ more: false, sheet: 'hold' }), W(900)] },
    { title: '选暂停原因，写说明，点「确定」', desc: '原因四选一：等客户、等备件、等第三方、其他（选「其他」必须写说明）。点「确定」后同样要等主管审批，工单上方会出现「暂停申请 · 等待主管审批」。',
      ops: [S('eng3-help', { assist: true, sheet: 'hold' }), W(700), P('hold-WaitParts'), X({ holdReason: 'WaitParts' }), W(500), T('holdNote', HOLD_NOTE), P('hold-ok'),
        X({ toast: 'loading:提交中' }), W(700), X({ sheet: '', toast: 'ok:已提交申请', req: ['hold'] }), W(1200), X({ toast: '' }), R('notices'), W(1200)] },
    { title: '主管同意后，工单变成「暂停搁置」', who: '售后主管', desc: '主管同意后，总进度写着「暂停搁置」和原因，「信息」里有一条灰色的提示。暂停期间不能打卡、不能提交完工。备件到了、可以继续时，跟主管说一声，由主管点「恢复处理」，工单回到暂停前的状态。',
      ops: [S('eng3-help', { assist: true, hold: true }), W(1200), R('holdbar'), W(1800)] },
    { title: '要换人：点「更多」→「转交」，选接手人、写原因', desc: '这张单你跟不下去了（出差、不是你的专业），点「更多」→「转交」。选一位接手的工程师，转交原因必填，点「转交给 ×××」。转交不用主管批，但要对方点「确认接手」才算数。',
      ops: [S('eng3-help', { assist: true }), W(800), P('btn-more'), X({ more: true }), W(1000), P('as-0'), X({ more: false, sheet: 'transfer' }), W(1000),
        P('eng-3'), X({ pick: 3 }), W(500), T('asNote', TR_NOTE), P('as-confirm'),
        X({ sheet: '', pick: 0, toast: 'none:已发起转交，等待 郑凯 确认', transfer: true }), W(1400), X({ toast: '' }), W(600)] },
    { title: '等对方确认；没确认前可以「撤回转交」', desc: '工单上方出现「转交待确认」。对方确认之前，这张单还是你负责，照常打卡；想反悔就点「撤回转交」。对方点了「确认接手」后，他成为负责人，你退出这张单、只能查看，你已经打的卡和工时都保留。对方拒绝的话，工单还在你手上。',
      ops: [S('eng3-help', { assist: true, transfer: true, asNote: TR_NOTE }), W(800), R('notices'), W(2200)] }
  ]);

  /* ---------- 收费确认 ---------- */
  var REASON = '设备已过保，需更换加热管和温控模块';
  GUIDE.flow('charge', '收费确认', '这张单要不要收费', [
    { title: '认领后，在工单里找到「收费确认」，点「去判断」', desc: '每张维修工单认领之后，都要先判断收不收费。认领成功时会自动弹出这个问题；当时点了「稍后再说」的，在工单详情里往下滑，找到蓝框的「收费确认」卡片，点「去判断」。',
      ops: [S('eng3-charge', {}), W(1000), R('charge'), W(900), P('charge-btn'), X({ sheet: true }), W(1000)] },
    { title: '选「不收费」还是「需要收费」，写原因', desc: '保修期内、免费处理的选「不收费」，点「确定不收费」就结束了。要收钱的选「需要收费」，收费原因必填。交给哪位销售：这张单有销售（销售提的单，或者分享过销售）就固定是他；没有销售的单，这里要你自己选一位。',
      ops: [S('eng3-charge', { sheet: true }), W(800), P('charge-no'), X({ charge: 'no' }), W(1300), P('charge-yes'), X({ charge: 'yes' }), W(800), T('reason', REASON), W(600)] },
    { title: '点「交给销售报价」', desc: '提交后卡片变成「等销售报价」，下面四步写着走到哪了、等谁处理。注意那行小字：收费确认走完之前，暂时不能到场打卡、开始处理和提交完工。金额由销售填，你这边全程看不到金额。',
      ops: [S('eng3-charge', { sheet: true, charge: 'yes', reason: REASON }), W(600), P('charge-go'), X({ toast: 'loading:提交中' }), W(700),
        X({ sheet: false, toast: 'ok:已交给销售报价', stage: 'quoting' }), W(1200), X({ toast: '' }), R('charge'), W(1500)] },
    { title: '销售报价后：等销售总监审核', who: '销售', desc: '销售在他的小程序里填好金额提交。你这边第 2 步打上绿勾，状态变成「等销售总监审核」。如果销售觉得不该收，他也可以直接定为「不收费」，你会收到提醒，继续处理就行。',
      ops: [S('eng3-charge', { stage: 'review' }), R('charge'), W(2200)] },
    { title: '销售总监审核后：等售后主管确认', who: '销售总监', desc: '销售总监审核时会选客户付没付款，所以卡片上多了一格「付款情况」。接下来等售后主管确认。',
      ops: [S('eng3-charge', { stage: 'confirm' }), R('charge'), W(2200)] },
    { title: '售后主管确认后：回到你手上，可以继续', who: '售后主管', desc: '主管确认后，状态变成绿色的「已确认，可以继续」，那行「暂时不能…」的小字也没了。你会收到微信提醒，这时候就可以去现场打卡、处理、提交完工了。',
      ops: [S('eng3-charge', { stage: 'done' }), R('charge'), W(2400)] }
  ]);

  /* ---------- 返厂维修 ---------- */
  var T1 = 'SF1432086675120', T2 = 'SF1432091157302';
  var save = function (okText, next) {
    return [P('save'), X({ toast: 'loading:保存中', submitting: true }), W(700), X({ toast: 'none:' + okText }), W(1100), S('eng3-factory', { stage: next }), W(500)];
  };
  GUIDE.flow('factory', '返厂维修', '设备寄回工厂修', [
    { title: '打开返厂工单，看「返厂流程」的五步', desc: '返厂的工单不用打卡，打开后默认停在「返厂流程」页签。从上到下五步：客户寄出 → 工厂收货 → 检测/维修 → 寄回客户 → 客户签收。蓝框的是现在该做的那一步，带着按钮。除了「检测/维修」，其余四步你作为负责工程师都可以记。',
      ops: [S('eng3-factory', { stage: 0 }), W(1200), R('fc-CustomerShipped'), W(1200), R('fc-CustomerSigned'), W(1800)] },
    { title: '第 1 步 客户寄出：选快递公司，填单号', desc: '客户把设备寄出来之后，点「记录客户寄出」。快递公司点一下方格，单号可以手输，也可以点「扫码」扫快递单。这一步销售（建单人）也可以记。',
      ops: [S('eng3-factory', { stage: 0 }), R('fc-CustomerShipped'), W(500), P('fc-btn'), S('eng3-fnode', { node: 'CustomerShipped' }), W(900),
        P('courier-sf'), X({ courier: '顺丰' }), W(500), T('trackingNo', T1), W(500)].concat(save('已记录客户寄出', 1), [R('fc-FactoryReceived'), W(1000)]) },
    { title: '第 2 步 工厂收货：拍一张收货照片，确认', desc: '设备到厂后，点「确认工厂收货」。收货照片至少 1 张，拍外观和随机配件；外箱有破损、缺东西就写在备注里。确认后工单自动进入「处理中」。',
      ops: [S('eng3-factory', { stage: 1 }), R('fc-FactoryReceived'), W(500), P('fc-btn'), S('eng3-fnode', { node: 'FactoryReceived' }), W(900),
        P('add-photo'), X({ photo: 'up' }), W(900), X({ photo: 'done' }), W(500), T('note', '外箱完好，配件齐全'), W(400)].concat(save('已确认工厂收货', 2), [R('fc-Repairing'), W(1000)]) },
    { title: '第 3 步 检测/维修：这一步不用点', desc: '工厂收货后，「检测/维修」自动变成进行中，右边写着到厂第几天。这一步不用你在小程序里操作。修好之后，记得在最上面那张黄色卡片里上传「返厂维修登记表（签字版）」，提交完工前必须有。',
      ops: [S('eng3-factory', { stage: 2 }), W(800), R('form'), W(1400), R('fc-ShippedBack'), W(1800)] },
    { title: '第 4 步 寄回客户：拍快递单照片', desc: '修好寄出时，点「寄回客户」。这一步快递单照片必须有，快递公司和单号可以不填（填了客户和销售查起来方便）。寄回之后，才能提交完工。',
      ops: [S('eng3-factory', { stage: 2 }), R('fc-ShippedBack'), W(500), P('fc-btn'), S('eng3-fnode', { node: 'ShippedBack' }), W(900),
        P('courier-sf'), X({ courier: '顺丰' }), W(400), T('trackingNo', T2), P('add-photo'), X({ photo: 'up' }), W(900), X({ photo: 'done' }), W(600)].concat(save('已记录寄回客户', 3), [R('fc-CustomerSigned'), W(1000)]) },
    { title: '第 5 步 客户签收：客户收到后记一下', desc: '客户收到设备后，点「记录客户签收」。签收凭证（比如签收截图）选填，备注里可以写谁确认的。这一步销售也可以记。',
      ops: [S('eng3-factory', { stage: 3 }), R('fc-CustomerSigned'), W(500), P('fc-btn'), S('eng3-fnode', { node: 'CustomerSigned' }), W(900),
        T('note', '客户赵工电话确认已收到'), W(500)].concat(save('已记录客户签收', 4), [R('fc-CustomerSigned'), W(900)]) },
    { title: '五步都打了绿勾，点「提交完工」', desc: '做完的步骤收成一行，点一下可以展开看明细，记错了可以「更正这一步」；快递单号右边点「复制」。寄回客户之后，底部就有「提交完工」了（不必等客户签收），提交后等主管验收。',
      ops: [S('eng3-factory', { stage: 4 }), W(1000), R('fc-CustomerShipped'), W(2600)] }
  ]);

  /* ---------- 修改设备资料、删除工单（v2.29 / v2.30） ---------- */
  var FIX_WHY = '现场铭牌上的编号和工单不一致', DEL_WHY = '重复建单，和前一张是同一个问题';
  GUIDE.flow('device', '修改设备资料', '铭牌和工单对不上', [
    { title: '在「信息」里找到「设备资料」，点「申请修改」', desc: '到现场发现型号、编号或项目编号和工单上写的不一样，打开这张工单，在「信息」里往下找到「设备资料」，点右上角的「申请修改」。负责的工程师和协助人都可以申请。',
      ops: [S('eng3-edit', { x: 'help' }), W(900), R('dev-edit'), W(900), P('dev-edit'), X({ sheet: 'dev' }), W(1500)] },
    { title: '改成对的，写明修改原因，点「提交申请」', desc: '照着铭牌改。少登记了设备就点「加一台设备」。「修改原因」必填。提交后由售后主管审批，同意之前工单上还是原来的资料，不影响你打卡和干活。',
      ops: [S('eng3-edit', { x: 'help', sheet: 'dev' }), R('dev-edit'), W(500), T('dvSn', 'HTR500-24112730'), T('dvNote', FIX_WHY), W(700), P('dv-ok'), X({ toast: 'loading:提交中' }), W(700),
        X({ sheet: '', st: 'wait', toast: 'ok:已提交申请' }), W(1200), X({ toast: '' }), R('notices'), W(1000)] },
    { title: '等主管审批；不想改了可以「撤回」', desc: '工单上方的黄色卡片写着你申请把什么改成什么。主管满 3 天没处理，系统会再提醒他，之后每 3 天提醒一次。暂停、协助人、升级服务方式的申请也是这样。',
      ops: [S('eng3-edit', { x: 'help', st: 'wait' }), W(700), R('notices'), W(2500)] },
    { title: '主管同意后，资料变成新的', who: '售后主管', desc: '同意后你会收到提醒，「设备资料」变成新的，工单记录里留一条「原来 → 改成」。驳回的话保持原样，上方会写明原因。',
      ops: [S('eng3-edit', { x: 'help', st: 'fixed' }), W(600), R('dev-last'), W(2300)] },
    { title: '自己建的、还没开始处理的单：直接改', desc: '你自己建的单，在「待认领」「待启动」的时候，按钮是「修改资料」，改好点「保存」马上生效，不用审批。',
      ops: [S('eng3-edit', { x: 'new' }), W(600), R('dev-edit'), W(700), P('dev-edit'), X({ sheet: 'dev' }), W(1000), T('dvSn', 'HTR500-25031870'), W(500), P('dv-ok'), X({ toast: 'loading:提交中' }), W(700),
        X({ sheet: '', st: 'fixed', toast: 'ok:已修改' }), W(1200), X({ toast: '' }), R('dev-last'), W(1300)] }
  ]);

  GUIDE.flow('delete', '删除工单', '自己建错了、重复了', [
    { title: '打开自己建的单，拉到最下面', desc: '只能删自己建的单，别人建的单看不到这个按钮。打开工单一直往下拉，最下面有红色的「删除工单」。',
      ops: [S('eng3-edit', { x: 'new' }), W(1000), R('del-btn'), W(1800)] },
    { title: '还没开始处理的单：点「删除工单」，直接删', desc: '看清楚提示，再点「删除」就删掉了，不用谁同意。删掉以后所有人都看不到，自己不能恢复。',
      ops: [S('eng3-edit', { x: 'new' }), R('del-btn'), W(700), P('del-btn'), X({ modal: 'del' }), W(1800), P('modal-ok'), X({ modal: '', toast: 'loading:提交中' }), W(700), X({ toast: 'ok:已删除' }), W(1100), S('eng-home'), W(1300)] },
    { title: '已经走下去的单：点「申请删除工单」，写明原因', desc: '开始处理过，或者有了打卡、工作内容、收费记录，就要申请。原因必填，写好点「提交」。',
      ops: [S('eng3-edit', { x: 'own' }), W(700), R('del-btn'), W(900), P('del-btn'), X({ modal: 'ask' }), W(900), T('reason', DEL_WHY), W(600), P('modal-ok'), X({ modal: '', toast: 'loading:提交中' }), W(700),
        X({ st: 'wait', toast: 'ok:已提交申请' }), W(1200), X({ toast: '' }), R('notices'), W(1000)] },
    { title: '等售后主管审批；反悔了可以「撤回」', desc: '同意之前工单照常进行。主管满 3 天没处理，系统会再提醒他，之后每 3 天提醒一次。人还在现场计时的时候删不了，要先离场打卡。',
      ops: [S('eng3-edit', { x: 'own', st: 'wait' }), W(700), R('notices'), W(2500)] },
    { title: '同意就删掉，驳回就照旧', who: '售后主管', desc: '同意后你会收到提醒，工单消失，这张单的打卡工时也不再算进统计。驳回的话工单保持原样，上方写明原因，就像这样。已经闭环的单不能删。',
      ops: [S('eng3-edit', { x: 'own', st: 'no' }), W(700), R('notices'), W(2500)] }
  ]);
})();
