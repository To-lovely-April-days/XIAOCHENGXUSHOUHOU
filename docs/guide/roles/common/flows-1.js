/* 所有人先看 · 教程：注册、登录、开启工单提醒、看通知、换头像和改密码 */
var CM_REG_FILLED = { name: CM.name, phone: CM.phone, password: CM.pwd, confirm: CM.pwd };
var CM_LOGIN_FILLED = { phone: CM.phone, password: CM.pwd };
var CM_HOME_CARD = { tip: false, old: true, ts: true, still: true };

GUIDE.flow('register', '我还没有账号', '先注册', [
  { title: '打开小程序，点「注册账号」', who: '你', desc: '第一次打开小程序会看到欢迎页。还没有账号的同事，点下面的「注册账号」。',
    ops: [S('cm-welcome'), W(1500), P('to-register'), S('cm-register'), W(700)] },
  { title: '填姓名、手机号，设一个密码', who: '你', desc: '姓名填真名。手机号填自己在用的号码，以后就用它登录。密码至少 8 位，要同时有字母和数字，再输一遍确认。',
    ops: [S('cm-register'), W(400), T('name', CM.name), T('phone', CM.phone), T('password', CM.pwd), T('confirm', CM.pwd), X({ focus: '' }), W(500)] },
  { title: '勾选隐私指引，点「提交注册」，再点「允许」', who: '你', desc: '先勾上「已阅读并同意《用户隐私保护指引》」，再点「提交注册」。这时微信会弹出一个通知授权，点「允许」，审批有结果时微信才能通知到你。点了「取消」也能注册，只是收不到结果通知。',
    ops: [S('cm-register', CM_REG_FILLED), W(500), P('agree'), X({ agreed: true }), W(500), P('submit'), X({ busy: true, sub: true }), W(1400),
      P('sub-allow'), X({ sub: false, toast: 'loading' }), W(900)] },
  { title: '看到「等待审批」就是提交成功了', who: '你', desc: '这时还不能登录，等审批人处理就行，一般当天会批。点「我知道了」可以先关掉，不用一直开着小程序等。',
    ops: [S('cm-pending'), W(2600)] },
  { title: '审批人收到微信提醒', who: '总经理助理', desc: '这一步和下一步由审批人来做，现在主要是总经理助理。有人提交注册，审批人的微信「服务通知」里会收到一条提醒，点它就直接打开这条申请。没看到提醒也没关系，打开小程序，首页「审批」里就有。',
    ops: [S('cm-wx-new'), W(2600)] },
  { title: '审批人选好岗位和部门，点「通过」', who: '总经理助理', desc: '在首页「待审批」里点这条申请，核对姓名，选岗位（部门会跟着带出来，不对可以改），点右下角「通过」，再确认一次。别的有审批权限的同事从「我的 → 注册审批」进去批，也是选岗位和部门。',
    ops: [S('cm-asst-home'), W(1300), P('reg-card'), S('cm-reg'), W(1000), P('pos-Engineer'), X({ position: 'Engineer' }), W(900), R('can'), W(900),
      P('approve'), X({ modal: true }), W(1500), P('modal-ok'), X({ modal: false, busy: true, toast: 'loading' }), W(700), X({ toast: 'ok' }), W(1100)] },
  { title: '你收到「审核结果通知」，点开它', who: '你', desc: '批下来以后，你的微信「服务通知」里会收到结果。写着「已通过」就可以登录了，点这条通知回到小程序。如果没通过，备注里会写原因，改好再提交一次。',
    ops: [S('cm-wx-result'), W(1900), P('wx-open'), S('cm-welcome'), W(800)] },
  { title: '点「登录」，输入密码', who: '你', desc: '点「登录」，手机号已经帮你填好了，输入注册时设的密码，勾选隐私指引，再点「登录」。',
    ops: [S('cm-welcome'), W(500), P('to-login'), S('cm-login', { phone: CM.phone }), W(700), T('password', CM.pwd), X({ focus: '' }), P('agree'), X({ agreed: true }), W(400),
      P('submit'), X({ busy: true, toast: 'loading' }), W(900)] },
  { title: '第一次登录：设个头像，进入首页', who: '你', desc: '头像会显示在工单和打卡记录里。点「使用微信头像」，在弹出来的面板里选一个；也可以从相册选或者拍一张。不想现在设就点右上角「跳过」，以后在「我的」里再换。设好后点「进入工作台」。',
    ops: [S('cm-avatar'), W(1300), P('use-wx'), X({ panel: true }), W(1200), P('avp-wx'), X({ panel: false, uploading: true, toast: 'loading' }), W(900),
      X({ uploading: false, set: true, toast: 'done' }), W(1200), X({ toast: '' }), W(300), P('enter'), S('cm-home', { av: true }), W(1000)] }
]);

GUIDE.flow('login', '已经有账号', '直接登录', [
  { title: '打开小程序，点「登录」', who: '你', desc: '注册已经批下来的，或者管理员已经在电脑后台帮你建好账号的，不用再注册，直接点「登录」。',
    ops: [S('cm-welcome'), W(1400), P('to-login'), S('cm-login'), W(700)] },
  { title: '输入手机号和密码', who: '你', desc: '手机号就是账号。密码是你注册时自己设的；账号是管理员帮你建的话，初始密码找他要。以前在这部手机上登录过，手机号会自动填好。',
    ops: [S('cm-login'), W(400), T('phone', CM.phone), T('password', CM.pwd), X({ focus: '' }), W(500)] },
  { title: '勾选隐私指引，点「登录」', who: '你', desc: '先勾上「已阅读并同意《用户隐私保护指引》」，再点「登录」。没勾就点登录，会提示「请先勾选同意隐私保护指引」。登录一次后，这部手机 30 天内不用再输密码。',
    ops: [S('cm-login', CM_LOGIN_FILLED), W(500), P('agree'), X({ agreed: true }), W(500), P('submit'), X({ busy: true, toast: 'loading' }), W(1000)] },
  { title: '还没设过头像的，设一个或者点「跳过」', who: '你', desc: '账号还没有头像时，登录后会先让你设一个，会显示在工单和打卡记录里。不想现在设就点右上角「跳过」，没有头像时显示你的姓。设过头像的人不会看到这一页，直接进首页。',
    ops: [S('cm-avatar'), W(1600), P('skip'), S('cm-home'), W(1200)] }
]);

GUIDE.flow('remind', '开启工单提醒', '微信通知', [
  { title: '点首页顶部「开启工单提醒」的「去开启」', who: '你', desc: '第一次登录，首页最上面会有一张「开启工单提醒」的卡片。开了以后，工单指派给你、申请有了结果，微信会提醒你。点右边的「去开启」。',
    ops: [S('cm-home'), W(1500), P('tip-open'), X({ modal: true }), W(1000)] },
  { title: '看一眼说明，点「去开启」', who: '你', desc: '先弹出来的是一段说明，告诉你下一个弹窗要怎么点。点「去开启」。',
    ops: [S('cm-home', { modal: true }), W(1500), P('modal-ok'), X({ modal: false, sub: true }), W(1000)] },
  { title: '先勾「总是保持以上选择，不再询问」，再点「允许」', who: '你', desc: '这一步最要紧：一定先把下面那行「总是保持以上选择，不再询问」勾上，再点「允许」。不勾的话只能收到一次提醒，后面的就收不到了。开好以后首页那张卡片会消失。',
    ops: [S('cm-home', { sub: true }), W(1100), P('sub-always'), X({ always: true }), W(800), P('sub-allow'), X({ sub: false, always: false, tip: false, toast: 'ok' }), W(1400), X({ toast: '' }), W(400)] },
  { title: '以后想看或者想改：「我的 → 提醒设置」', who: '你', desc: '点底部「我的」，「提醒设置」那一行右边写着「已开启」就对了。首页那张卡片被关掉了、或者换了手机，也是从这里进去，点最上面的「微信通知授权」重新开。',
    ops: [S('cm-home', { tip: false }), W(700), P('tab-me'), S('cm-me', { sub: '已开启' }), W(1000), P('mi-notices'), S('cm-notices'), W(1200)] },
  { title: '不想收的那一类，把开关关掉', who: '你', desc: '提醒分成几类，每一类后面有个开关，不想收哪一类就关掉哪一类，随时可以再打开。关掉只是不再发到微信，工单里的记录和首页的待办不受影响。',
    ops: [S('cm-notices'), W(1100), P('sw-charge'), X({ off: 'charge', toast: '已关闭' }), W(1500), X({ toast: '' }), W(400), P('sw-charge'), X({ off: '', toast: '已打开' }), W(1400), X({ toast: '' })] }
]);

GUIDE.flow('inbox', '看通知', '小程序里的通知', [
  { title: '有新通知，屏幕上方会滑下来一张卡片', who: '你', desc: '开着小程序的时候，有新通知会从上面滑下来一张卡片（最多晚半分钟）。卡片过 6 秒会自己收起，下面那条线走完就收。',
    ops: [S('cm-home', { tip: false, old: true }), W(1200), X({ ts: true, left: 6 }), W(1000), X({ left: 5, still: true }), W(1000), X({ left: 4 }), W(700)] },
  { title: '点一下卡片，展开看内容', who: '你', desc: '点一下卡片就展开了，能看到是谁、哪个客户、哪张单，而且不会再自己收起。点「去看看」直接进这张工单；看完了点右上角的叉关掉。',
    ops: [S('cm-home', Object.assign({ left: 4 }, CM_HOME_CARD)), W(700), P('ts-hd'), X({ open: true }), W(2400)] },
  { title: '点叉关掉卡片，再点底部的「我的」', who: '你', desc: '卡片收起了或者关掉了，通知并没有丢，在「我的」里还能找到。有没看过的通知时，底部「我的」图标右上角会有一个红点，「通知」那一行写着还有几条没看。',
    ops: [S('cm-home', Object.assign({ open: true }, CM_HOME_CARD)), W(800), P('ts-close'), X({ ts: false }), W(900), P('tab-me'), S('cm-me', { unread: 1, sub: '已开启', old: true }), W(1000)] },
  { title: '点「通知」，看最近收到的', who: '你', desc: '「通知」那一行右边的数字是还没看的条数。点进去是最近 50 条通知，没看过的右上角有红点。点哪一条，就进那一张工单。',
    ops: [S('cm-me', { unread: 1, sub: '已开启', old: true }), W(800), P('mi-inbox'), S('cm-inbox'), W(2200)] },
  { title: '右上角「提醒设置」：选哪些要发到微信', who: '你', desc: '这里的通知只有打开小程序才看得到。想让微信也提醒你，点右上角「提醒设置」，确认「微信通知授权」是已开启，再把要收的那几类打开。',
    ops: [S('cm-inbox'), W(900), P('ib-set'), S('cm-notices'), W(1600)] }
]);

GUIDE.flow('profile', '换头像、改密码', '在「我的」里', [
  { title: '点底部的「我的」', who: '你', desc: '头像、密码、通知这些和自己有关的设置，都在「我的」里。',
    ops: [S('cm-home', { tip: false }), W(1100), P('tab-me'), S('cm-me', { sub: '已开启' }), W(1100)] },
  { title: '点「更换头像」，选一张照片', who: '你', desc: '点「更换头像」，可以现拍一张，也可以从相册里选，选好会自动上传，提示「头像已更新」就换好了。想直接用微信头像的话，点最上面自己的头像。',
    ops: [S('cm-me', { sub: '已开启' }), W(700), P('mi-avatar'), X({ sheet: true }), W(1200), P('as-1'), X({ sheet: false, uploading: true, toast: 'loading' }), W(1000),
      X({ uploading: false, av: true, toast: 'done' }), W(1400), X({ toast: '' })] },
  { title: '点「修改密码」', who: '你', desc: '初始密码是别人给的，或者觉得密码不安全了，就在这里改。',
    ops: [S('cm-me', { sub: '已开启', av: true }), W(700), P('mi-password'), S('cm-password'), W(1000)] },
  { title: '输入原密码，再输两遍新密码', who: '你', desc: '先输现在用的密码，再输新密码。新密码至少 8 位，要同时有字母和数字，不能和原密码一样。最下面那行「还差：…」会告诉你还有哪一格没填。',
    ops: [S('cm-password'), W(500), T('oldPassword', CM.pwd), T('newPassword', CM.newPwd), T('confirm', CM.newPwd), X({ focus: '' }), W(500)] },
  { title: '点「保存」', who: '你', desc: '三格都填了，「保存」才会变蓝。保存成功会提示「密码已修改」，然后自动回到「我的」。这个密码小程序和电脑后台是同一个，下次登录用新密码。',
    ops: [S('cm-password', { oldPassword: CM.pwd, newPassword: CM.newPwd, confirm: CM.newPwd }), W(600), P('save'), X({ busy: true }), W(700), X({ busy: false, toast: 'ok' }), W(1200),
      S('cm-me', { sub: '已开启', av: true }), W(800)] }
]);
