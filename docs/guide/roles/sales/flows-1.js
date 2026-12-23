/* 销售 · 教程：新建工单、看工单进度、售后分享给我的单、提价格建议、收费报价、客户 */
function mix(a, b) { return Object.assign({}, a, b); }

/* ---------- 新建工单：表单一步一步填出来的样子 ---------- */
var NEW1 = { urgent: true };
var NEW2 = mix(NEW1, { customerName: '苏州启衡生物科技有限公司', contactName: '沈一鸣', contactPhone: '13800001234', addr: { name: '星湖街 218 号', address: ADDR_A, picked: true } });
var NEW3 = mix(NEW2, { projectNo: 'HT-2024-0318', devName: '高压反应釜', devSn: 'HTR500-24031801', devModel: 'HTR-500', sat: true });
var NEW4 = mix(NEW3, { faultDate: '12月8日', period: '上午', symptom: SYMPTOM_A, customerTried: '断电重启，检查过电源线', siteEnvironment: '通风橱内，220V 单相电' });
var NEW5 = mix(NEW4, { media: true, lock: true });
/* 点「最近客户」/ 从客户页带过来的资料 */
var PRE = { customerName: '苏州启衡生物科技有限公司', contactName: '沈一鸣', contactPhone: '13800001234', addr: { name: '', address: ADDR_A, picked: true },
  projectNo: 'HT-2024-0318', devName: '高压反应釜', devSn: 'HTR500-24031801', devModel: 'HTR-500', sat: true };

GUIDE.flow('new', '新建工单', '替客户报修', [
  { title: '点底部中间的「新建」', desc: '客户来报修，就在这里建一张工单。点底部中间黑色的「新建」，或者首页「我的工单」右边的「新建」，都会打开同一张表。',
    ops: [S('sal-home', { before: true }), W(1500), P('tab-create'), S('sal-new', {}), W(1200)] },
  { title: '先选类型', desc: '四组方格点一下就选中。「工单来源」默认是销售转报；「紧急程度」客户着急就选紧急；「维修类型」拿不准先选现场，只有现场的单工程师才需要打卡。销售建的都是维修工单，安装调试的单由售后来建。',
    ops: [S('sal-new', {}), W(900), P('opt-urgency-0'), X({ urgent: true }), W(1100)] },
  { title: '填客户，地址在地图上选', desc: '客户单位写全称，联系人和电话写现场能找到的那个人。点「客户地址」会打开微信的地图，在地图上选好位置再回来——现场的单必须选点，工程师到场打卡要用它算距离。',
    ops: [S('sal-new', NEW1), R('sec-customer'), W(400), T('customerName', NEW2.customerName), T('contactName', NEW2.contactName), T('contactPhone', NEW2.contactPhone), P('addr'), W(500), X({ addr: NEW2.addr }), W(1100)] },
  { title: '填项目编号和设备', desc: '项目编号必填。设备写名称、铭牌上的编号和型号，一个项目有几台坏了就点「添加设备」一台一台加。再选这个项目有没有做完 SAT，下面的时间可以先不填。',
    ops: [S('sal-new', NEW2), R('sec-device'), W(400), T('projectNo', NEW3.projectNo), T('devName', NEW3.devName), T('devSn', NEW3.devSn), T('devModel', NEW3.devModel), P('sat-1'), X({ sat: true }), W(1000)] },
  { title: '把故障写清楚', desc: '选故障是哪天、上午下午还是晚上发生的；「故障现象」照客户的原话写，报了什么错也写上；再写客户自己试过什么、现场是什么环境。写得越清楚，工程师越少回头问你。',
    ops: [S('sal-new', NEW3), R('sec-fault'), W(400), P('fault-date'), X({ faultDate: NEW4.faultDate }), W(400), P('fault-period'), X({ period: NEW4.period }), W(400),
      T('symptom', NEW4.symptom), T('customerTried', NEW4.customerTried), T('siteEnvironment', NEW4.siteEnvironment), W(800)] },
  { title: '加附件；不想让工程师看到的，长按设成仅销售和主管可见', desc: '点「添加」可以拍照、从相册选，或者选微信聊天里的文件，选了就自动上传。合同、报价这类不方便给工程师看的，长按那个附件，选「设为仅销售和主管可见」，左上角会多一把小锁。',
    ops: [S('sal-new', NEW4), R('media-hint'), W(500), P('add-Other'), X({ as: 'pick' }), W(1100), P('as-0'), X({ as: '', media: true }), W(1200),
      P('media-0'), X({ as: 'lock' }), W(1200), P('as-0'), X({ as: '', lock: true }), W(1200)] },
  { title: '点「提交到工单大厅」', desc: '必填的没填完时，按钮上面会写「还差：……」，按钮是灰的。填齐了点提交，工单就发布到工单大厅等工程师认领，页面自动跳到这张工单的详情，现在的进度是「待认领」。',
    ops: [S('sal-new', NEW5), R('media-hint'), W(700), P('submit'), X({ submitting: true, toast: 'loading' }), W(800), X({ toast: 'done' }), W(1000), S('sal-detail', { o: 'A-new' }), W(1800)] },
  { title: '老客户再报修：点首页的「最近客户」', desc: '首页「最近客户」那一行是你最近提过单的客户。点一下名字，客户、联系人、地址、项目编号和设备都替你填好了，只要补上这次的故障就能提交。',
    ops: [S('sal-home', {}), W(1300), P('recent-0'), S('sal-new', PRE), W(1400), R('sec-device'), W(1600)] }
]);

GUIDE.flow('track', '看工单进度', '单子走到哪一步了', [
  { title: '首页「我的工单」：一张单一张卡片', desc: '每张卡片写着客户、设备，下面的圆点一行一行写出走到了哪一步：谁认领的、几点到场，蓝色字是现在这一步。上面一排可以按「待认领 / 进行中 / 待验收 / 已闭环」筛。',
    ops: [S('sal-home', {}), W(1700), P('hf-doing'), X({ filter: 'doing' }), W(1500), P('hf-all'), X({ filter: 'all' }), W(900)] },
  { title: '单子多了，点底部的「工单」按状态找', desc: '「工单」页上面两个页签是「维修工单」和「安装调试」，下面一排是状态，数字是这个状态有几张。刚进来停在「待认领」，点别的状态就换一批；最右边的「全部」看所有。',
    ops: [S('sal-home', {}), W(600), P('tab-orders'), S('sal-orders', {}), W(1400), P('st-InProgress'), X({ status: 'InProgress' }), W(1400), P('st-all'), X({ status: '' }), W(1100)] },
  { title: '「全部 / 我建的 / 分享给我的」', desc: '你只看得到归你的工单：自己建的，加上售后分享给你、别的销售转接给你的。别的销售的单在这里看不到。这三个按钮可以只看其中一种。',
    ops: [S('sal-orders', { status: '' }), W(800), P('mine-created'), X({ mine: 'created' }), W(1400), P('mine-shared'), X({ mine: 'shared' }), W(1400), P('mine-all'), X({ mine: '' }), W(900)] },
  { title: '点卡片进详情，先看「总进度」', desc: '点任意一张卡片打开工单。最上面是客户和地址，「总进度」一眼看出现在是什么状态、做完了四步里的几步。这张单是「处理中」，工程师正在客户现场。',
    ops: [S('sal-orders', { status: '' }), W(700), P('card-A'), S('sal-detail', { o: 'A' }), W(2000)] },
  { title: '往下看「处理步骤」和每一条动态', desc: '「处理步骤」把认领、到场、处理、完工四步分开写：谁在什么时候认领、几点到场、现场待了多久。再往下的「进度」是完整的时间记录，谁做了什么都在里面，最下面灰色的是还没到的步骤。',
    ops: [S('sal-detail', { o: 'A' }), W(700), R('step-last'), W(1600), R('timeline'), W(1800), R('note'), W(1400)] },
  { title: '点「信息」看故障、设备和处理人', desc: '「信息」里是建单时填的故障情况、客户联系人、设备资料，还有现在是哪位工程师在处理。「附件资料」里是照片和文件。销售只能看和提价格建议，改派、作废、定价都由售后主管操作。',
    ops: [S('sal-detail', { o: 'A' }), W(500), P('dt-info'), X({ tab: 'info' }), W(2200)] }
]);

GUIDE.flow('shared', '售后分享给我的单', '售后建的单，分享给你看', [
  { title: '售后把单分享给你时，顶上会弹出通知', desc: '有些单是售后工程师或售后主管建的，客户是你的，他们会把单分享给你。这时小程序顶上滑下来一张卡片「工单分享给你」。点一下卡片可以展开看是谁分享的、哪家客户，点「去看看」直接打开工单。',
    ops: [S('sal-home', { note: 'closed' }), W(1800), P('ts-hd'), X({ note: 'open' }), W(2000)] },
  { title: '卡片没来得及看：到「我的 → 通知」里找', desc: '卡片几秒钟后会自己收起。底部「我的」上有红点，说明有没看过的通知：点「我的」，再点「通知」，最近的通知都在这里，右上角有红点的是还没看过的，点一条就打开那张工单。',
    ops: [S('sal-home', { dot: true }), W(900), P('tab-me'), S('sal-me', {}), W(1300), P('mi-inbox'), S('sal-inbox', {}), W(2000)] },
  { title: '在「工单」页点「分享给我的」', desc: '分享来的单和你自己建的单放在一起。点「分享给我的」只看这一类：卡片上有蓝色的「售后分享」标记，最下面一行写着是谁建单并分享给你的。',
    ops: [S('sal-orders', {}), W(900), P('st-all'), X({ status: '' }), W(900), P('mine-shared'), X({ mine: 'shared' }), W(2000)] },
  { title: '点进去，顶上的蓝色提示写着是谁分享的', desc: '打开工单，最上面有一条蓝色提示「售后分享给你的工单」，写着谁、什么时候分享的。下面和别的工单一样，可以看总进度和处理步骤。',
    ops: [S('sal-orders', { status: '', mine: 'shared' }), W(700), P('card-C'), S('sal-detail', { o: 'C' }), W(2200)] },
  { title: '分享来的单只能看', desc: '往下看：「建单人」是售后的同事，「销售」一行是你，带「售后分享」标记。分享来的单你可以看详情、进度和附件，也可以给主管提价格建议；改派、作废、定价都不归你。售后取消分享后，这张单你就看不到了。',
    ops: [S('sal-detail', { o: 'C' }), W(700), R('sales-cell'), W(1800), R('note'), W(1600)] }
]);

GUIDE.flow('price', '提价格建议', '给主管一个参考价', [
  { title: '打开要提建议的那张工单', desc: '工单的服务价格由售后主管来定。你了解客户情况，可以先给主管提一个建议价。从首页或「工单」页点开这张单。',
    ops: [S('sal-home', {}), W(1200), P('card-A'), S('sal-detail', { o: 'A' }), W(1400)] },
  { title: '找到「服务价格」，点旁边的「提建议」', desc: '往下滑到「服务价格」这一行，现在写着「未定价」。点旁边蓝色的「提建议」，底下弹出「价格建议」。工单闭环或作废以后就不能再提了。',
    ops: [S('sal-detail', { o: 'A' }), W(600), R('head'), W(900), P('price-link'), X({ sheet: 'price' }), W(1400)] },
  { title: '填建议价格，可以写一句备注', desc: '填你建议收多少钱，保内免费就填 0。备注选填，写上理由主管更好判断，比如「老客户，建议优惠」。',
    ops: [S('sal-detail', { o: 'A', sheet: 'price' }), R('head'), W(500), T('amount', '2800'), T('note', '老客户，建议优惠'), W(800)] },
  { title: '点「提交建议」', desc: '提交后，「服务价格」下面多一行「我方建议 ¥2,800」，右边写着「待主管确认」，售后主管会收到提醒。想改的话再点一次「提建议」重新提交。价格只有销售和主管看得到，工程师看不到。',
    ops: [S('sal-detail', { o: 'A', sheet: 'price', amount: '2800', note: '老客户，建议优惠' }), R('head'), W(600), P('sheet-ok'), X({ toast: 'loading' }), W(700),
      X({ sheet: '', toast: '已提交价格建议', o: 'A-suggested' }), W(1300), X({ toast: '' }), W(1500)] },
  { title: '主管定价后，这里显示最终价格', who: '售后主管', desc: '建议只是给主管参考，最后收多少由售后主管决定。主管定价以后，「服务价格」这一行变成定下来的金额，「待主管确认」的标记消失，动态里也会记一条。',
    ops: [S('sal-detail', { o: 'A-priced' }), R('head'), W(1800), R('timeline'), W(1600)] }
]);

GUIDE.flow('quote', '收费报价', '工程师说要收费，你来报价', [
  { title: '首页出现「1 笔收费等你处理」，点它', desc: '工程师认领后判断这张单要收费，就会交给你报价，你会收到提醒，首页上多一条淡黄色的提示。只有一笔时点它直接打开那张工单；有好几笔时点开是一个清单，再点其中一笔。',
    ops: [S('sal-home', {}), W(1700), P('charge-bar'), S('sal-detail', { o: 'F-quote' }), W(1400)] },
  { title: '在「收费确认」卡片上点「去报价」', desc: '工单里有一张蓝色边框的「收费确认」卡片，写着走到哪一步：工程师已经发起、写了为什么要收费，现在等你报价。报价确认之前，工程师不能到场打卡和开始处理，所以请尽快。',
    ops: [S('sal-detail', { o: 'F-quote' }), W(600), R('charge-btn'), W(1700), P('charge-btn'), X({ sheet: 'quote' }), W(1400)] },
  { title: '填收费金额和报价说明', desc: '上面是工程师写的收费原因。填要向客户收多少钱（必填），「报价说明」选填，可以写费用是怎么算出来的，方便后面的人审核。',
    ops: [S('sal-detail', { o: 'F-quote', sheet: 'quote' }), R('charge-btn'), W(500), T('amount', '3200'), T('note', '配件 2,400 + 人工 800'), W(800)] },
  { title: '这张单不该收费：点左边的「不收费」', desc: '如果和客户确认后不收钱（比如还在保修期内），点左边的「不收费」，会先问你一句，确认后这张单记为不收费，工程师收到提醒继续处理。这里只是看一下，点「取消」回去。',
    ops: [S('sal-detail', { o: 'F-quote', sheet: 'quote', amount: '3200', note: '配件 2,400 + 人工 800' }), R('charge-btn'), W(700), P('sheet-back'), X({ modal: 'free' }), W(2000), P('modal-cancel'), X({ modal: '' }), W(800)] },
  { title: '点「提交销售总监审核」', desc: '提交后卡片变成「等销售总监审核」（界面上的「销售总监」就是销售主管），上面列出你报的金额和说明。被退回的话卡片上会有一条黄色的退回原因，你再点「去报价」改了重新提交。',
    ops: [S('sal-detail', { o: 'F-quote', sheet: 'quote', amount: '3200', note: '配件 2,400 + 人工 800' }), R('charge-btn'), W(600), P('sheet-ok'), X({ toast: 'loading' }), W(700),
      X({ sheet: '', toast: '已提交审核', o: 'F-review' }), W(1300), X({ toast: '' }), W(1500)] },
  { title: '销售主管审核', who: '销售主管', desc: '销售主管看金额和说明，选客户是不是已经付款，同意后转给售后主管。这时卡片上多了「付款情况」和审核意见，状态变成「等售后主管确认」。',
    ops: [S('sal-detail', { o: 'F-confirm' }), R('charge'), W(2400)] },
  { title: '售后主管确认，工程师继续处理', who: '售后主管', desc: '售后主管确认后，卡片变成绿色的「已确认收费」，四步都打上了勾，「服务价格」自动记成你报的金额，工单回到工程师手上继续处理。整个过程你不用再做什么。',
    ops: [S('sal-detail', { o: 'F-done' }), R('charge'), W(2400)] }
]);

/* ---------- 客户 ---------- */
var CU_EDIT = { edit: true, name: '苏州启衡生物科技有限公司', contactName: '沈一鸣', contactPhone: '13800001234', address: ADDR_A, projectNo: 'HT-2024-0318',
  devName: '高压反应釜', devSn: 'HTR500-24031801', devModel: 'HTR-500', sat: true, satDate: '2024-06-18' };
var CU_NEW1 = { name: '嘉兴博远新材料有限公司', contactName: '钱蓉', contactPhone: '13800005678' };
var CU_NEW2 = mix(CU_NEW1, { projectNo: 'HT-2026-1105', devName: '平行反应器', devSn: 'HTP6-26110501', devModel: 'HTP-6' });

GUIDE.flow('customers', '客户', '客户资料和报修记录', [
  { title: '点底部的「客户」', desc: '这里是你的客户名单。每一行写着联系人、有几台设备、报修过几次；右边的小标记提醒你这家有几张单在进行中，或者有收费在等你报价。你提过工单的客户会自动出现在这里。',
    ops: [S('sal-home', {}), W(1000), P('tab-extra'), S('sal-customers', {}), W(1900)] },
  { title: '客户多了就搜一下', desc: '在搜索框里输客户名、联系人或项目编号的几个字，下面马上只剩对得上的。点输入框右边的叉清掉。',
    ops: [S('sal-customers', {}), W(600), T('kw', '启衡'), W(1500), P('kw-clear'), X({ kw: '' }), W(800)] },
  { title: '点一家客户，看资料和设备', desc: '最上面是报修次数、设备台数和累计收费，下面是联系人、地址、SAT 情况。点联系人那一行可以直接打电话，点地址可以打开地图。再往下是登记在这家名下的设备。',
    ops: [S('sal-customers', {}), W(600), P('cu-qh'), S('sal-customer', {}), W(1700), R('cd-devices'), W(1500)] },
  { title: '往下是这家的报修记录', desc: '这家客户每次报修的工单都列在这里，新的在前：单号、设备、收了多少钱、现在走到哪一步。点任意一条可以打开那张工单。',
    ops: [S('sal-customer', {}), W(500), R('cd-orders'), W(900), R('cd-o-2'), W(2000)] },
  { title: '点「编辑」改客户资料', desc: '联系人换了、要补一句备注，点右上角的「编辑」。改好后点最下面的「保存客户」，回到客户页就是新的了。已经有工单的客户，客户单位名称不能改。',
    ops: [S('sal-customer', {}), W(700), P('cd-edit'), S('sal-customer-edit', CU_EDIT), W(1200), T('note', '进厂要提前一天预约，到了找门卫登记'), W(600),
      P('ce-save'), X({ submitting: true, toast: 'loading' }), W(700), X({ toast: 'done' }), W(900), S('sal-customer', { noted: true }), W(1600)] },
  { title: '新客户：点右上角的「新建客户」', desc: '还没报过修的新客户，可以先把资料存进来。回到「客户」页点右上角的「新建客户」，先填客户单位、联系人和联系电话；地址和备注选填。',
    ops: [S('sal-customers', {}), W(700), P('cu-new'), S('sal-customer-edit', {}), W(1000), T('name', CU_NEW1.name), T('contactName', CU_NEW1.contactName), T('contactPhone', CU_NEW1.contactPhone), W(700)] },
  { title: '填项目编号和设备，点「保存客户」', desc: '项目编号必填，设备选填、可以加多台。底部按钮上面会提示还差什么，填齐了点「保存客户」，保存后直接进入这位客户的页面。',
    ops: [S('sal-customer-edit', CU_NEW1), R('sec-proj'), W(500), T('projectNo', CU_NEW2.projectNo), T('devName', CU_NEW2.devName), T('devSn', CU_NEW2.devSn), T('devModel', CU_NEW2.devModel), W(500),
      P('ce-save'), X({ submitting: true, toast: 'loading' }), W(700), X({ toast: 'done' }), W(900), S('sal-customer', { id: 'new' }), W(1800)] },
  { title: '客户报修时：点「给这个客户新建工单」', desc: '在客户页点「给这个客户新建工单」，客户、联系人、地址、项目编号和设备都带过去了，你只要选类型、写这次的故障，就可以提交到工单大厅。',
    ops: [S('sal-customer', {}), W(900), P('cd-new-order'), S('sal-new', mix(PRE, { dev2: true, satDate: '2024-06-18' })), W(1500), R('sec-device'), W(1700)] }
]);

/* ---------- 修改设备资料、删除工单（v2.29 / v2.30） ---------- */
GUIDE.flow('device', '修改设备资料', '型号、编号填错了', [
  { title: '打开工单，点「信息」，找到「设备资料」', desc: '建单时把型号、编号或项目编号填错了，不用重新建单。打开这张工单，点「信息」，往下找到「设备资料」这张卡片。',
    ops: [S('sal-detail', { o: 'A-new' }), W(700), P('dt-info'), X({ tab: 'info' }), W(600), R('dev-last'), W(1500)] },
  { title: '还没开始处理的单：点「修改资料」，改完就生效', desc: '自己建的单，在「待认领」「待启动」的时候可以直接改。点「修改资料」，改好点「保存」，马上就是新的。一个项目有几台设备，可以点「加一台设备」补上。',
    ops: [S('sal-detail', { o: 'A-new', tab: 'info' }), R('dev-edit'), W(500), P('dev-edit'), X({ sheet: 'dev' }), W(1200), T('dvSn', 'HTR500-24031810'), W(600), P('dv-ok'), X({ toast: 'loading' }), W(700),
      X({ sheet: '', o: 'A-new-fixed', toast: '已修改' }), W(1200), X({ toast: '' }), R('dev-last'), W(1400)] },
  { title: '改了什么，「进度」里都有记录', desc: '点「进度」往下看，会多一条「修改设备资料」，写着谁改的、原来是什么、改成了什么。',
    ops: [S('sal-detail', { o: 'A-new-fixed', tab: 'info' }), R('dt-progress'), W(500), P('dt-progress'), X({ tab: 'progress' }), W(600), R('timeline'), W(2200)] },
  { title: '工程师开始处理以后：点「申请修改」', desc: '工程师已经到场或开始处理了，就不能直接改，按钮会变成「申请修改」。售后分享给你的单，也是走申请。',
    ops: [S('sal-detail', { o: 'A-dev' }), W(500), P('dt-info'), X({ tab: 'info' }), W(500), R('dev-edit'), W(900), P('dev-edit'), X({ sheet: 'dev' }), W(1600)] },
  { title: '改好内容，写明修改原因，点「提交申请」', desc: '把错的地方改对，「修改原因」必填，写一句为什么要改。提交后由售后主管审批，同意之前工单上还是原来的资料。',
    ops: [S('sal-detail', { o: 'A-dev', tab: 'info', sheet: 'dev' }), R('dev-edit'), W(500), T('dvSn', 'HTR500-24031810'), T('dvNote', DEV_WHY), W(700), P('dv-ok'), X({ toast: 'loading' }), W(700),
      X({ sheet: '', o: 'A-dev-wait', toast: '已提交申请' }), W(1200), X({ toast: '' }), R('notices'), W(1000)] },
  { title: '等售后主管审批；不想改了可以「撤回」', desc: '工单上方多一张黄色卡片，写着你申请把什么改成什么。主管满 3 天没处理，系统会再提醒他，之后每 3 天提醒一次，不用你去催。一张单同时只能有一条修改申请。',
    ops: [S('sal-detail', { o: 'A-dev-wait' }), W(600), R('notices'), W(2600)] },
  { title: '主管同意后，资料就变成新的', who: '售后主管', desc: '同意后你会收到提醒，「设备资料」变成新的内容。主管驳回的话保持原样，工单上方会写明驳回的原因。已经闭环或作废的单不能再改。',
    ops: [S('sal-detail', { o: 'A-dev-ok', tab: 'info' }), W(500), R('dev-last'), W(2400)] }
]);

GUIDE.flow('delete', '删除工单', '建错了、重复了', [
  { title: '打开工单，拉到最下面', desc: '只能删自己建的单。打开那张工单，一直往下拉，最下面有红色的「删除工单」。',
    ops: [S('sal-home', {}), W(900), P('card-B'), S('sal-detail', { o: 'B' }), W(900), R('del-btn'), W(1500)] },
  { title: '还没开始处理的单：点「删除工单」，直接删', desc: '还没走下去的单（没人开始处理，也没有打卡和收费），点一下，看清楚提示再点「删除」就删掉了，不用谁同意。删掉以后所有人都看不到，自己不能恢复。',
    ops: [S('sal-detail', { o: 'B' }), R('del-btn'), W(700), P('del-btn'), X({ modal: 'del' }), W(1800), P('modal-ok'), X({ modal: '', toast: 'loading' }), W(700), X({ toast: '已删除' }), W(1100), S('sal-home', { gone: 'B' }), W(1500)] },
  { title: '已经走下去的单：点「申请删除工单」', desc: '工程师已经开始处理，或者有了打卡、工作内容、收费记录，就不能直接删了，最下面会变成「申请删除工单」。',
    ops: [S('sal-detail', { o: 'A-del' }), W(700), R('del-btn'), W(1200), P('del-btn'), X({ modal: 'ask' }), W(1500)] },
  { title: '写明删除原因，点「提交」', desc: '原因必填，写清楚为什么要删，比如重复建单。提交后，由你的主管（销售主管）来审批。',
    ops: [S('sal-detail', { o: 'A-del', modal: 'ask' }), R('del-btn'), W(500), T('reason', DEL_WHY), W(700), P('modal-ok'), X({ modal: '', toast: 'loading' }), W(700), X({ o: 'A-del-wait', toast: '已提交申请' }), W(1200), X({ toast: '' }), R('notices'), W(1200)] },
  { title: '等销售主管审批；反悔了可以「撤回」', desc: '同意之前工单照常进行，工程师该干什么还干什么。主管满 3 天没处理，系统会再提醒他，之后每 3 天提醒一次。不想删了就点「撤回」。',
    ops: [S('sal-detail', { o: 'A-del-wait' }), W(600), R('notices'), W(2500)] },
  { title: '主管同意，工单就删掉了', who: '销售主管', desc: '同意后你会收到提醒，这张单从列表里消失，所有人都看不到，它的打卡工时和收费也不再算进统计。',
    ops: [S('sal-home', { gone: 'A' }), W(2600)] },
  { title: '主管驳回，工单照旧', who: '销售主管', desc: '驳回的话工单保持原样，上方会写明是谁驳回的、为什么。已经闭环的单不能删。',
    ops: [S('sal-detail', { o: 'A-del-no' }), W(600), R('notices'), W(2500)] }
]);
