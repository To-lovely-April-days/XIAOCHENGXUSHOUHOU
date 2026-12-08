/* 总经理助理 · 教程：审批注册、人员和权限、销售转接、看工时、导出 Excel、我的 */
GUIDE.flow('approve', '审批注册', '新同事注册后，由你通过或驳回', [
  { title: '打开小程序，首页就是审批列表', desc: '你的首页就是「审批」。每张卡片是一条注册申请：申请人、手机号、什么时候提交的、已经等了多久。右上角变成橙色的是等了一个小时以上的，先处理这些。',
    ops: [S('ast-home'), W(2200), R('reg-39'), W(1400)] },
  { title: '点一条申请', desc: '点卡片就打开这条申请。上面的「已通过」「已驳回」两个页签可以回头查以前处理过的。',
    ops: [S('ast-home'), W(700), P('reg-41'), S('ast-reg', { id: 41 }), W(900)] },
  { title: '核对姓名，不是真名就改掉', desc: '注册时填的姓名可能是昵称。点一下姓名，直接改成真名——通过以后，工单上显示的就是这个名字。手机号对一下是不是本人的。',
    ops: [S('ast-reg', { id: 41 }), W(800), T('name', '孙浩'), W(900)] },
  { title: '选岗位，再看一眼部门', desc: '岗位决定他能做什么，只能选一个：售后工程师、销售、销售主管、售后主管。选了岗位，部门会自动带出常用的那个，不对就在下面点一下换掉。最下面会写清楚「通过后他能做什么、不能做什么」。',
    ops: [S('ast-reg', { id: 41, name: '孙浩' }), W(700), P('pos-Engineer'), X({ position: 'Engineer', department: '售后部门' }), W(1100), R('can'), W(1800)] },
  { title: '点「通过」，再点一次确认', desc: '点底部绿色的「通过」，弹出的确认框里会再写一遍岗位和部门，没问题就点「通过」。通过后他马上就能登录。',
    ops: [S('ast-reg', { id: 41, name: '孙浩', position: 'Engineer', department: '售后部门' }), W(600), P('approve'), X({ modal: 'approve' }), W(1500), P('modal-ok'),
      X({ modal: '', toast: ['loading', '提交中'] }), W(700), X({ toast: ['ok', '已通过'] }), W(1000)] },
  { title: '自动到下一条；不该通过的点「驳回」并写原因', desc: '处理完一条，会自动打开下一条等着的申请，不用退回列表。不认识的人、填错的，点红色的「驳回」，写一句原因——对方能看到这句话，不写提交不了。',
    ops: [S('ast-reg', { id: 39 }), W(1300), P('reject'), X({ modal: 'reject' }), W(700), T('reason', '手机号和入职登记的不一致，请用登记的手机号重新注册'), W(900), P('modal-ok'),
      X({ modal: '', toast: ['loading', '提交中'] }), W(700), X({ toast: ['ok', '已驳回'] }), W(1000)] },
  { title: '回到列表，随时能查处理结果', desc: '全部处理完会自动回到列表；中途想回去，点左上角的返回。「已通过」「已驳回」里能看到刚才处理的两条，驳回的还写着原因。这里只留最近 50 条。',
    ops: [S('ast-home', { done: true }), W(1200), P('tab-Approved'), X({ tab: 'Approved' }), W(1600), P('tab-Rejected'), X({ tab: 'Rejected' }), W(1800)] }
]);

GUIDE.flow('staff', '人员和权限', '改岗位、部门，开关账号', [
  { title: '点底部的「人员」', desc: '「人员」里是公司所有账号，每人一张卡片：岗位、账号在不在用、部门、什么时候加入的，还有有没有额外权限。',
    ops: [S('ast-home'), W(1200), P('tab-extra'), S('ast-staff'), W(1500)] },
  { title: '按部门找，或者直接搜', desc: '上面一排是部门，点一下只看这个部门的人。人多的时候在搜索框里输姓名，或者手机号的后四位。',
    ops: [S('ast-staff'), W(700), P('dept-售后部门'), X({ dept: '售后部门' }), W(1400), P('dept-all'), X({ dept: '' }), W(600), T('kw', '刘洋'), W(1200)] },
  { title: '点这个人的卡片', desc: '卡片右下角写着「改权限」的可以改，点进去。',
    ops: [S('ast-staff', { kw: '刘洋' }), W(700), P('row-5'), S('ast-person', { id: 5 }), W(1300)] },
  { title: '改岗位、部门和注册审批权限', desc: '岗位和部门点一下就换。下面「其他」里有两个开关：「注册审批权限」打开后他也能审批别人的注册；「账号在用」关掉后他就登录不了了（离职时关，工单记录都还在）。',
    ops: [S('ast-person', { id: 5 }), W(700), P('pos-Supervisor'), X({ position: 'Supervisor' }), W(1100), R('other'), P('sw-approve'), X({ canApprove: true }), W(1500)] },
  { title: '点「保存」，再确认', desc: '改了东西，底部的「保存」才会亮。点保存，确认框里会把改了什么一条一条列出来，核对一遍再点「保存」。岗位变了的话，他需要重新登录一次。',
    ops: [S('ast-person', { id: 5, position: 'Supervisor', canApprove: true }), W(600), P('save'), X({ modal: true }), W(1800), P('modal-ok'),
      X({ modal: false, toast: ['loading', '保存中'] }), W(700), X({ toast: ['ok', '已保存'] }), W(1000)] },
  { title: '有些账号在这里改不了', desc: '卡片右下角写着「查看」的只能看：你自己、管理员（包括带管理员权限的人）、总经理、别的总经理助理。这几类要到电脑后台才能改。另外，姓名、手机号、重置密码、给管理员权限，也都要去电脑后台。',
    ops: [S('ast-staff', { dept: '售后部门' }), W(1000), P('row-3'), S('ast-person', { id: 3 }), W(2400)] }
]);

GUIDE.flow('handover', '销售转接', '销售离职、换岗时，把他名下的交给别人', [
  { title: '在「人员」里点这位销售', desc: '销售离职或者换岗之前，先把他名下的工单和客户交给另一位销售，不然这些单就没人跟了。点底部「人员」，切到「销售部门」，点他的卡片。',
    ops: [S('ast-staff'), W(900), P('dept-销售部门'), X({ dept: '销售部门' }), W(1200), P('row-7'), S('ast-person', { id: 7 }), W(1000)] },
  { title: '看「他名下的」，点「转接给另一位销售」', desc: '销售的账号页上多一块「名下的」：进行中的工单、已结束的工单、客户、等他报价的收费，各有多少。点下面蓝色的「转接给另一位销售」。',
    ops: [S('ast-person', { id: 7 }), W(1800), P('to-handover'), S('ast-handover'), W(1000)] },
  { title: '选接手的人', desc: '「转接给谁」里列的是其他在职的销售，每人下面写着他现在名下有多少，方便你挑一个不太忙的。点一下选中。',
    ops: [S('ast-handover'), W(900), P('to-9'), X({ toId: 9 }), W(1300)] },
  { title: '选转哪些（默认全部）', desc: '四样东西默认全部打勾。有不想转的，点一下把勾去掉。同名的客户对方已经有了的，不会重复转。',
    ops: [S('ast-handover', { toId: 9 }), W(500), R('part-charges'), W(700), P('part-closedOrders'), X({ off: { closedOrders: true } }), W(1200), P('part-closedOrders'), X({ off: {} }), W(900)] },
  { title: '离职的话，顺手停用他的账号', desc: '「转完之后」这个开关打开，转接完成的同时就把他的账号停用：他登录不了，以前的工单记录都保留。只是换岗、人还在，就不要打开。',
    ops: [S('ast-handover', { toId: 9 }), R('sw-disable'), W(600), P('sw-disable'), X({ disable: true }), W(1500)] },
  { title: '点「确认转接」，看清楚再确认', desc: '确认框里写着把谁的、多少东西、转给谁。转了之后没有一键撤回——要退回去，只能反过来再转一次。没问题点「确认转接」。',
    ops: [S('ast-handover', { toId: 9, disable: true }), R('submit'), W(500), P('submit'), X({ modal: true }), W(2200), P('modal-ok'),
      X({ modal: false, toast: ['loading', '转接中'] }), W(800), S('ast-handover', { toId: 9, disable: true, done: true }), W(600)] },
  { title: '转好了', desc: '结果页写着一共转了多少。接手的人会收到通知；每张工单的动态里都记了一条「转接」，以后查得到。点「完成」回去。',
    ops: [S('ast-handover', { toId: 9, disable: true, done: true }), W(2600), P('finish'), W(400)] }
]);

GUIDE.flow('hours', '看工时', '所有工程师的现场工时，只看不改', [
  { title: '点底部的「工时」', desc: '「工时」里是所有工程师这个月的现场工时，和电脑后台是同一份数据。你只能看，不能改。',
    ops: [S('ast-home'), W(1200), P('tab-hours'), S('ast-hours'), W(1500)] },
  { title: '先看全组小结', desc: '最上面的大数字是全组这个月的现场工时。旁边的小柱子一天一根，越高说明那天全组干得越久；红色的那根是有人没打离场卡。下面一行是人数、出差天数、补录次数、缺卡次数。',
    ops: [S('ast-hours'), W(900), R('sum'), W(2800)] },
  { title: '点箭头换月份', desc: '月份两边的箭头可以往前、往后翻。翻到当月就不能再往后了。',
    ops: [S('ast-hours'), W(600), P('prev'), X({ month: 11 }), W(1800), P('next'), X({ month: 12 }), W(900)] },
  { title: '每个工程师一张卡片', desc: '卡片右上角是他这个月的现场工时。中间那条颜色：绿色是打卡齐全，橙色是有主管补录的，红色是有缺离场卡的——缺卡那几天没有计工时，要售后主管补录后才会算进去。',
    ops: [S('ast-hours'), W(700), R('row-6'), W(2600)] },
  { title: '点一个人，看每天的明细', desc: '点卡片进去，是这个人这个月每一天的记录：去了哪家客户、几点到场、几点离场、这一天算了多少小时。没打离场卡的写成红色，主管补录的会注明原因。',
    ops: [S('ast-hours'), W(600), P('row-5'), S('ast-staff-hours'), W(1600), R('note'), W(1800)] }
]);

GUIDE.flow('export', '导出 Excel', '工时表、工单台账', [
  { title: '在工时页点右上的「导出 Excel」', desc: '点底部「工时」，右上角绿色的「导出 Excel」。要导哪个月，先用左边的箭头翻到那个月再点。',
    ops: [S('ast-hours'), W(1200), P('export'), X({ sheet: 'pick' }), W(1200)] },
  { title: '选导出什么', desc: '「工时表」是每个人的工时汇总、每天的统计和原始打卡明细；「工单台账」是这个月建的所有工单（按建单日期算），带收费明细。',
    ops: [S('ast-hours', { sheet: 'pick' }), W(800), P('kind-orders'), X({ kind: 'orders' }), W(1500), P('kind-hours'), X({ kind: 'hours' }), W(900)] },
  { title: '工时表可以只导几个人的', desc: '「谁的」默认是全部工程师。只要某几个人的，就在下面把他们勾上；想改回全部，点一下「全部工程师」。月份就是上一页选的那个月，在这里改不了。',
    ops: [S('ast-hours', { sheet: 'pick' }), W(600), P('pick-4'), X({ picked: { 4: true } }), W(800), P('pick-5'), X({ picked: { 4: true, 5: true } }), W(1200)] },
  { title: '点「生成 Excel」', desc: '点一下，等几秒。生成的文件和电脑后台导出的是同一份。',
    ops: [S('ast-hours', { sheet: 'pick', picked: { 4: true, 5: true } }), W(500), P('gen'), X({ exporting: true }), W(1400), X({ exporting: false, sheet: 'done' }), W(1200)] },
  { title: '打开看看，或者发到微信', desc: '手机上不能直接把文件存到电脑。点「打开看看」可以先在手机上看一眼；点「发到微信」，选一个聊天（比如「文件传输助手」）发过去，再到电脑微信里另存。',
    ops: [S('ast-hours', { sheet: 'done', picked: { 4: true, 5: true } }), W(1800), P('share'), W(1200)] }
]);

GUIDE.flow('me', '我的', '看自己的权限，改密码，退出', [
  { title: '点底部的「我的」', desc: '最上面是你自己的账号：姓名、手机号、岗位和部门。点头像可以换头像。',
    ops: [S('ast-home'), W(1200), P('tab-me'), S('ast-me'), W(1600)] },
  { title: '「我的权限」写着你能做什么', desc: '打绿勾的是你能做的：审批注册、管人员和权限、看工时和导出、登录电脑后台。打灰叉的是你在小程序里做不了的：看工单、指派、定价、补录缺卡——这些要么去电脑后台，要么找售后主管。',
    ops: [S('ast-me'), W(800), R('perm'), W(3000)] },
  { title: '通知、提醒、改密码都在「设置」里', desc: '「通知」里是发给你的消息，比如有新的注册申请；「提醒设置」管微信要不要提醒你；「修改密码」改登录密码。忘了密码，请售后主管在电脑后台重置。',
    ops: [S('ast-me'), R('mi-version'), W(3000)] },
  { title: '换手机或者不用了，点「退出登录」', desc: '最下面是「退出登录」。退出后要重新输手机号和密码才能进来，这部手机也收不到提醒了。平时不用退出。',
    ops: [S('ast-me'), R('logout'), W(600), P('logout'), X({ modal: true }), W(2200), P('modal-cancel'), X({ modal: false }), W(600)] }
]);
