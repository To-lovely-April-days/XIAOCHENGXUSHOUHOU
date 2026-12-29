/* 总经理助理 · 画面：审批列表、注册申请、人员、改权限、销售转接、工时、工时明细、导出、我的
 * 演示里的「今天」是 2026 年 12 月 8 日 周二 9:41；人名、手机号都是编的。 */
(function () {
  var ME = { id: 2, name: '何雯' };

  /* ---------- 小工具 ---------- */
  function kv(cells, first, cls) {
    return '<div class="az-kv' + (first ? ' is-first' : '') + (cls ? ' ' + cls : '') + '">' + cells.map(function (c) {
      return '<div class="az-kv-i">' + c[0] + '<div class="az-kv-v ' + (c[2] || '') + '">' + c[1] + '</div></div>';
    }).join('') + '</div>';
  }
  /** 微信自带的 <switch>（样式在 frame.css 末尾） */
  function sw(on, disabled, t) {
    return '<span class="wx-switch ' + (on ? 'on' : '') + (disabled ? ' dis' : '') + '"' + (t ? ' data-t="' + t + '"' : '') + ' style="--c:#5B77F0"></span>';
  }
  /** 输入框里的光标（正在输入时） */
  function caret(on) { return on ? '<span style="display:inline-block;width:1.5px;height:1.1em;margin-left:1px;background:#5B77F0;vertical-align:-2px"></span>' : ''; }
  /** 首页（pages/home）的页头 */
  function homeHead() {
    return '<div class="home-pin"><div style="height:44px"></div><div class="head" style="height:44px;padding-right:97px"><div class="head-user">' +
      '<div class="head-avatar">' + avatar(ME, 36) + '</div><div class="head-text"><div class="head-name ellipsis">' + ME.name + '</div><div class="head-sub ellipsis">12月8日 周二 · 总经办</div></div></div></div></div>';
  }
  function toastOf(s) {
    return s.toast ? WX.toast(s.toast[0], s.toast[1]) : '';
  }

  /* ---------- 注册申请 ---------- */
  var REGS = [
    { id: 41, no: 'REG-1208-041', name: '小孙', phone: '13800003141', status: 'Pending', submit: '今天 09:26', wait: '15 分钟', badge: '刚提交', long: false },
    { id: 40, no: 'REG-1208-040', name: '吴倩', phone: '13800003140', status: 'Pending', submit: '今天 08:03', wait: '1 小时 38 分', badge: '等了 1 小时', long: true },
    { id: 39, no: 'REG-1207-039', name: '郑凯', phone: '13800003139', status: 'Pending', submit: '12月7日 16:40', wait: '17 小时 1 分', badge: '等了 17 小时', long: true },
    { id: 38, no: 'REG-1203-038', name: '许悦', phone: '13800003138', status: 'Approved', submit: '12月3日 10:12', review: '12月3日 10:40' },
    { id: 37, no: 'REG-1202-037', name: '钱伟', phone: '13800003137', status: 'Rejected', submit: '12月2日 14:05', review: '12月2日 15:20', reason: '不是公司员工，请联系你的对接销售。' }
  ];
  var REJECT_REASON = '手机号和入职登记的不一致，请用登记的手机号重新注册';
  /** done = 这一段教程里的两条已经处理完之后 */
  function regs(done) {
    return REGS.map(function (r) {
      if (!done) return r;
      if (r.id === 41) return Object.assign({}, r, { name: '孙浩', status: 'Approved', review: '今天 09:43' });
      if (r.id === 39) return Object.assign({}, r, { status: 'Rejected', review: '今天 09:44', reason: REJECT_REASON });
      return r;
    });
  }
  var POSITIONS = [
    { key: 'Engineer', name: '售后工程师', dept: '售后部门', can: '认领工单、打卡、写每日工作、提交完工', cannot: '指派、定价、审批注册、登录电脑后台' },
    { key: 'Sales', name: '销售', dept: '销售部门', can: '新建工单、看自己的客户和工单、报价', cannot: '看别人的客户、指派、审批注册、登录电脑后台' },
    { key: 'SalesManager', name: '销售主管', dept: '销售部门', can: '销售能做的，加上看本分公司的全部工单、审核收费', cannot: '指派、定价、审批注册、登录电脑后台' },
    { key: 'Supervisor', name: '售后主管', dept: '售后部门', can: '指派、验收闭环、定价、看统计、批暂停和协助人', cannot: '登录电脑后台（要另外开管理员权限）' }
  ];
  var DEPARTMENTS = ['售后部门', '销售部门', '软件部门', '总经办'];
  function posOf(key) { return POSITIONS.filter(function (p) { return p.key === key; })[0]; }

  /* 首页（pages/home + components/home-assistant）：注册审批列表 */
  GUIDE.screen('ast-home', function (s) {
    var tab = s.tab || 'Pending', all = regs(s.done);
    var rows = all.filter(function (r) { return r.status === tab; }).sort(function (a, b) { return b.id - a.id; });
    var count = function (k) { return all.filter(function (r) { return r.status === k; }).length; };
    return '<div class="pg-home"><div class="page tabbar-space">' + homeHead() +
      '<div class="cp-home-assistant"><div class="ha"><div class="ha-pin" style="top:88px"><div class="az-tabs">' +
      [['Pending', '待审批'], ['Approved', '已通过'], ['Rejected', '已驳回']].map(function (t) {
        return '<div class="az-tab ' + (tab === t[0] ? 'is-on' : '') + '" data-t="tab-' + t[0] + '">' + t[1] + (count(t[0]) ? '<span class="az-tab-n">(' + count(t[0]) + ')</span>' : '') + '</div>';
      }).join('') + '</div>' +
      '<div class="az-sort"><div class="ha-sort" data-t="sort">提交时间：<span class="az-sort-v">最新在前</span>' + ico('down', '#1D1D1F', 16) + '</div>' +
      '<div class="az-sort-r" data-t="filter">' + ico('sliders', '#1D1D1F', 16) + '筛选</div></div></div>' +
      rows.map(function (r) {
        var pending = r.status === 'Pending';
        return '<div class="az-card" data-t="reg-' + r.id + '"><div class="az-card-hd"><div class="az-grow"><div class="az-lb">申请编号</div><div class="az-id az-num">' + r.no + '</div></div>' +
          (pending ? '<div class="az-badge ' + (r.long ? 'is-warn' : '') + '">' + r.badge + '</div>' : '') + '</div>' +
          '<div class="az-band ' + (pending ? '' : r.status === 'Approved' ? 'is-ok' : 'is-bad') + '">' + (pending ? '待审批' : r.status === 'Approved' ? '已通过' : '已驳回') + '</div>' +
          kv([['申请人', r.name], ['手机号', r.phone.replace(/^(\d{3})(\d{4})(\d{4})$/, '$1 $2 $3'), 'az-num']], true) +
          kv([['提交时间', r.submit, 'az-num'], pending ? ['已等待', r.wait, r.long ? 'is-red' : 'is-blue'] : [r.status === 'Approved' ? '通过时间' : '驳回时间', r.review, 'az-num']]) +
          (r.status === 'Rejected' && r.reason ? kv([['驳回原因', r.reason, 'is-plain']]) : '') + '</div>';
      }).join('') +
      (tab !== 'Pending' ? '<div class="az-note ha-tail">只显示最近 50 条处理过的。</div>' : '') +
      '</div></div></div></div>' + tabbar('Assistant', 'home');
  });

  /* 一条注册申请（pages/registration）
   * 状态：id 哪一条；name 改过的姓名；position / department；modal = approve | reject；reason 驳回原因；toast；done 前一条已处理（「后面还有」少一条） */
  GUIDE.screen('ast-reg', function (s) {
    var id = s.id || 41, r = REGS.filter(function (x) { return x.id === id; })[0];
    var name = s.name == null ? r.name : s.name, picked = s.position ? posOf(s.position) : null;
    var left = id === 41 ? 2 : 1;
    var reason = s.reason || '';
    var rejectModal = '<div class="wx-mask"><div class="wx-modal"><h4>驳回 ' + r.name + ' 的注册</h4>' +
      '<p><span data-t="reason" style="display:block;min-height:44px;padding:10px 12px;border-radius:6px;background:#F7F7F7;text-align:left;font-size:16px;line-height:1.5;color:' + (reason ? '#1D1D1F' : '#B2B2B2') + '">' +
      (reason ? h(reason) : (s.focus === 'reason' ? '' : '驳回原因（必填，对方能看到）')) + caret(s.focus === 'reason') + '</span></p>' +
      '<div class="bt"><div data-t="modal-cancel">取消</div><div data-t="modal-ok" style="color:#C81E2B">驳回</div></div></div></div>';
    return '<div class="pg-registration">' + navBar(r.no, true) + '<div class="rg-page">' +
      '<div class="az-sec">申请人信息</div><div class="az-box">' +
      '<div class="az-strip"><div class="az-strip-no az-num">1</div><div class="az-grow"><div class="az-lb">姓名（可以改成真名）</div>' +
      '<div class="az-input" data-t="name" style="line-height:22px">' + (name ? h(name) : (s.focus === 'name' ? '' : '<span style="color:#AEAEB2;font-weight:400">请填写姓名</span>')) + caret(s.focus === 'name') + '</div></div></div>' +
      '<div class="az-band ">待审批</div>' +
      kv([['手机号', r.phone, 'az-num'], ['申请编号', r.no, 'az-num']], true) +
      kv([['提交时间', r.submit, 'az-num'], ['后面还有', left + ' 条待审批']]) + '</div>' +
      '<div class="az-sec">分配权限 · 岗位<span class="az-sec-n">（必选）</span></div><div class="az-box" data-t="positions">' +
      POSITIONS.map(function (p, i) {
        return '<div class="az-opt ' + (i === 0 ? 'is-first' : '') + ' ' + (s.position === p.key ? 'is-on' : '') + '" data-t="pos-' + p.key + '"><div class="az-radio"></div><div class="az-grow">' +
          '<div class="az-opt-a">' + p.name + '</div><div class="az-opt-b">' + p.can + '</div></div></div>';
      }).join('') + '</div>' +
      '<div class="az-sec">分配权限 · 部门<span class="az-sec-n">（必选）</span></div><div class="az-box"><div class="az-chips" data-t="depts">' +
      DEPARTMENTS.map(function (d) { return '<div class="az-chip ' + (s.department === d ? 'is-on' : '') + '" data-t="dept-' + d + '">' + d + '</div>'; }).join('') + '</div></div>' +
      (picked ? '<div class="az-sec">通过后他能做什么</div><div class="az-box" data-t="can">' +
        kv([['岗位', picked.name], ['部门', s.department || '还没选']], true) +
        kv([['能做', picked.can, 'is-plain'], ['不能做', picked.cannot, 'is-plain']]) + '</div>' : '') +
      '<div class="az-note" data-t="note">这里只能分这四个岗位。管理员、总经理、总经理助理，以及「注册审批权限」，要到电脑后台设置；通过之后也可以在「人员」里再改。</div>' +
      '</div>' +
      '<div class="az-foot"><div class="az-btn is-reject" data-t="reject">驳回</div><div class="az-btn is-approve" data-t="approve">通过</div></div></div>' +
      (s.modal === 'approve' ? WX.modal('通过 ' + h(name) + ' 的注册', '岗位：' + picked.name + '<br>部门：' + s.department + '<br>通过后他马上可以登录。', '通过', null, '#1E7A3C') : '') +
      (s.modal === 'reject' ? rejectModal : '') + toastOf(s);
  });

  /* ---------- 人员 ---------- */
  var STAFF = [
    { id: 1, name: '高建国', phone: '138****0001', position: 'GeneralManager', positionName: '总经理', department: '总经办', enabled: true, join: '2025/03/01' },
    { id: 2, name: '何雯', phone: '138****0002', position: 'Assistant', positionName: '总经理助理', department: '总经办', enabled: true, join: '2025/03/01', canApprove: true },
    { id: 3, name: '罗敏', phone: '138****0003', position: 'Supervisor', positionName: '售后主管', department: '售后部门', enabled: true, join: '2025/03/02', isAdmin: true, canApprove: true },
    { id: 4, name: '周明', phone: '138****0004', position: 'Engineer', positionName: '售后工程师', department: '售后部门', enabled: true, join: '2025/03/05', editable: true },
    { id: 5, name: '刘洋', phone: '138****0005', position: 'Engineer', positionName: '售后工程师', department: '售后部门', enabled: true, join: '2025/06/16', editable: true },
    { id: 6, name: '赵磊', phone: '138****0006', position: 'Engineer', positionName: '售后工程师', department: '售后部门', enabled: true, join: '2026/02/24', editable: true },
    { id: 7, name: '陈静', phone: '138****0007', position: 'Sales', positionName: '销售', department: '销售部门', enabled: true, join: '2025/03/05', editable: true },
    { id: 8, name: '林涛', phone: '138****0008', position: 'SalesManager', positionName: '销售主管', department: '销售部门', enabled: true, join: '2025/03/05', editable: true },
    { id: 9, name: '许悦', phone: '138****0009', position: 'Sales', positionName: '销售', department: '销售部门', enabled: true, join: '2026/12/03', editable: true },
    { id: 10, name: '方杰', phone: '138****0010', position: 'Engineer', positionName: '售后工程师', department: '售后部门', enabled: false, join: '2025/09/01', editable: true }
  ];
  function staffOf(id) { return STAFF.filter(function (x) { return x.id === id; })[0]; }
  function extraText(x) {
    var a = [];
    if (x.isAdmin) a.push('电脑后台管理员');
    if (x.canApprove) a.push('注册审批');
    return a.length ? a.join('、') : '没有';
  }
  /** 销售名下的东西（v2.26） */
  var OWN = {
    7: { openOrders: 4, closedOrders: 9, customers: 6, charges: 1 },
    8: { openOrders: 3, closedOrders: 12, customers: 8, charges: 0 },
    9: { openOrders: 2, closedOrders: 5, customers: 4, charges: 0 }
  };
  function ownLine(o) {
    var a = [];
    if (o.openOrders) a.push(o.openOrders + ' 张进行中');
    if (o.closedOrders) a.push(o.closedOrders + ' 张已结束');
    if (o.customers) a.push(o.customers + ' 个客户');
    if (o.charges) a.push(o.charges + ' 笔待报价');
    return a.length ? '名下 ' + a.join(' · ') : '名下还没有工单和客户';
  }

  /* 人员（pages/extra + components/staff-list）。状态：dept 部门页签；kw 搜索的字 */
  GUIDE.screen('ast-staff', function (s) {
    var kw = (s.kw || '').trim(), dept = s.dept || '';
    var pool = STAFF.filter(function (r) { return !kw || r.name.indexOf(kw) >= 0 || r.phone.indexOf(kw) >= 0; });
    var tabs = [['', '全部', pool.length]].concat(DEPARTMENTS.map(function (d) { return [d, d, pool.filter(function (r) { return r.department === d; }).length]; }));
    var rows = pool.filter(function (r) { return !dept || r.department === dept; }).sort(function (a, b) { return (a.enabled === b.enabled ? 0 : (a.enabled ? -1 : 1)) || a.id - b.id; });
    return '<div class="pg-extra">' + navBar('', false) + '<div class="page tabbar-space"><div class="cp-staff-list"><div class="sl">' +
      '<div class="sl-pin" style="top:88px"><div class="sl-top"><div class="sl-title">人员</div><div class="sl-sub">共 10 人<span> · 已停用 1</span></div></div>' +
      '<div class="sl-tabs-s mp-sx"><div class="az-tabs is-scroll">' + tabs.map(function (t) {
        return '<div class="az-tab ' + (dept === t[0] ? 'is-on' : '') + '" data-t="dept-' + (t[0] || 'all') + '">' + t[1] + '<span class="az-tab-n">(' + t[2] + ')</span></div>';
      }).join('') + '</div></div>' +
      '<div class="sl-search">' + ico('search', '#AEAEB2', 18) + '<div class="sl-input" data-t="kw" style="line-height:40px">' +
      (s.kw ? h(s.kw) : (s.focus === 'kw' ? '' : '<span class="sl-ph">搜索姓名或手机号后四位</span>')) + caret(s.focus === 'kw') + '</div>' +
      (s.kw ? '<div class="sl-x" data-t="kw-clear">' + ico('close', '#8A8A8E', 16) + '</div>' : '') + '</div></div>' +
      (rows.length ? rows.map(function (r) {
        return '<div class="az-card" data-t="row-' + r.id + '"><div class="az-card-hd">' + avatar(r, 40) +
          '<div class="az-grow"><div class="az-nm">' + r.name + '</div><div class="az-sub az-num">' + r.phone + '</div></div>' +
          '<span class="az-rb is-' + r.position + '">' + r.positionName + '</span></div>' +
          '<div class="az-band ' + (r.enabled ? 'is-ok' : 'is-bad') + '">' + (r.enabled ? '账号在用' : '已停用') + '</div>' +
          kv([['部门', r.department], ['加入时间', r.join, 'az-num']], true) +
          '<div class="az-kv sl-ft"><span class="az-grow">额外权限：' + extraText(r) + '</span><span class="sl-go ' + (r.editable ? '' : 'is-off') + '">' + (r.editable ? '改权限' : '查看') + '</span></div></div>';
      }).join('') : '<div class="az-state">' + (kw ? '没有找到这个人' : '这个部门还没有人') + '</div>') +
      '</div></div></div></div>' + tabbar('Assistant', 'extra');
  });

  /* 一个人的账号（pages/staff）。状态：id；position / department / canApprove / enabled 改过的值；modal；toast */
  GUIDE.screen('ast-person', function (s) {
    var p = staffOf(s.id || 5), own = OWN[p.id];
    var position = s.position || p.position, department = s.department || p.department;
    var canApprove = s.canApprove == null ? !!p.canApprove : s.canApprove, enabled = s.enabled == null ? p.enabled : s.enabled;
    var dirty = position !== p.position || department !== p.department || canApprove !== !!p.canApprove || enabled !== p.enabled;
    var lock = p.id === ME.id ? '这是你自己的账号，不能在这里改。' : '这个账号是' + (p.isAdmin && p.position !== 'Admin' ? '带管理员权限的' + p.positionName : p.positionName) + '，要到电脑后台才能改。';
    var changes = [];
    if (position !== p.position) changes.push('岗位改成「' + posOf(position).name + '」');
    if (department !== p.department) changes.push('部门改成「' + department + '」');
    if (canApprove !== !!p.canApprove) changes.push(canApprove ? '开通注册审批权限' : '收回注册审批权限');
    if (enabled !== p.enabled) changes.push(enabled ? '重新启用账号' : '停用账号（他会马上登录不了）');
    if (position !== p.position && enabled !== false) changes.push('岗位变了，他需要重新登录一次。');
    return '<div class="pg-staff">' + navBar(p.name, true) + '<div class="st-page">' +
      '<div class="az-sec">账号信息</div><div class="az-box"><div class="az-strip">' + avatar(p, 36) +
      '<div class="az-grow"><div class="az-lb">姓名</div><div class="az-nm">' + p.name + '</div></div><span class="az-rb is-' + p.position + '">' + p.positionName + '</span></div>' +
      kv([['手机号', p.phone, 'az-num'], ['加入时间', p.join, 'az-num']], true) + '</div>' +
      (p.editable ? '' : '<div class="az-note" data-t="lock">' + lock + '</div>') +
      (own ? '<div class="az-sec" data-t="own">' + p.name + '名下的<span class="az-sec-n">（离职、换岗前先转接）</span></div><div class="az-box"><div class="st-own">' +
        [[own.openOrders, '进行中工单'], [own.closedOrders, '已结束工单'], [own.customers, '客户'], [own.charges, '待报价', own.charges ? 'is-warn' : '']].map(function (x) {
          return '<div class="st-own-i"><div class="st-own-n az-num ' + (x[2] || '') + '">' + x[0] + '</div><div class="st-own-l">' + x[1] + '</div></div>';
        }).join('') + '</div><div class="st-own-go" data-t="to-handover">' + ico('transfer', '#3D56C4', 18) + '<span class="az-grow">转接给另一位销售</span>' + ico('right', '#3D56C4', 16) + '</div></div>' : '') +
      '<div class="az-sec">岗位<span class="az-sec-n">（决定他能做什么）</span></div><div class="az-box">' +
      (p.editable ? '<div class="az-chips">' + POSITIONS.map(function (x) { return '<div class="az-chip ' + (position === x.key ? 'is-on' : '') + '" data-t="pos-' + x.key + '">' + x.name + '</div>'; }).join('') + '</div>'
        : '<div class="az-chips"><div class="az-chip is-on">' + p.positionName + '</div></div>') + '</div>' +
      '<div class="az-sec">部门</div><div class="az-box"><div class="az-chips">' +
      DEPARTMENTS.map(function (d) { return '<div class="az-chip ' + (department === d ? 'is-on' : (p.editable ? '' : 'is-off')) + '" data-t="dept-' + d + '">' + d + '</div>'; }).join('') + '</div></div>' +
      '<div class="az-sec" data-t="other">其他</div><div class="az-box">' +
      '<div class="az-sw is-first"><div class="az-grow"><div class="az-sw-a">注册审批权限</div><div class="az-sw-b">' + (p.isAdmin ? '管理员自带，关不掉' : '打开后他也能审批别人的注册') + '</div></div>' + sw(canApprove, !p.editable, 'sw-approve') + '</div>' +
      '<div class="az-sw"><div class="az-grow"><div class="az-sw-a">账号在用</div><div class="az-sw-b">关掉后他登录不了，工单记录都保留</div></div>' + sw(enabled, !p.editable, 'sw-enabled') + '</div></div>' +
      (p.editable ? '<div class="az-note" data-t="note">姓名和手机号在这里不能改；重置密码、给管理员权限，要到电脑后台。</div>' : '') +
      '</div>' +
      (p.editable ? '<div class="az-foot"><div class="az-btn is-plain" data-t="cancel">取消</div><div class="az-btn is-main ' + (dirty ? '' : 'is-off') + '" data-t="save">保存</div></div>' : '') +
      '</div>' +
      (s.modal ? WX.modal('保存对 ' + p.name + ' 的修改', changes.join('<br>'), '保存', null, '#2F6BEB') : '') + toastOf(s);
  });

  /* 销售转接（pages/handover）：把陈静名下的交给另一位销售。
   * 状态：toId 接手的人；off 不转的那几项 { closedOrders: true }；disable 转完停用账号；modal；toast；done 转完了 */
  GUIDE.screen('ast-handover', function (s) {
    var from = staffOf(7), f = OWN[7], off = s.off || {};
    var cands = [staffOf(8), staffOf(9)], to = s.toId ? staffOf(s.toId) : null;
    var parts = [
      { key: 'openOrders', label: '进行中的工单', desc: '还没闭环的，接手的人继续跟进', unit: ' 张' },
      { key: 'closedOrders', label: '已结束的工单', desc: '已闭环、已作废的，留着查记录', unit: ' 张' },
      { key: 'customers', label: '客户', desc: '对方已经有的同名客户不会重复转', unit: ' 个' },
      { key: 'charges', label: '待报价的收费', desc: '工程师提了收费、等他报价的', unit: ' 笔' }
    ].map(function (p) { return Object.assign(p, { count: f[p.key], on: f[p.key] > 0 && !off[p.key] }); });
    var ready = !!to && (s.disable || parts.some(function (p) { return p.on; }));
    if (s.done) {
      return '<div class="pg-handover">' + navBar('销售转接', true) + '<div class="hv-page">' +
        '<div class="hv-done"><div class="hv-done-ic">' + ico('check', '#FFFFFF', 30) + '</div><div class="hv-done-t">已转接给 ' + to.name + '</div><div class="hv-done-s">原来在 ' + from.name + ' 名下</div></div>' +
        '<div class="az-box"><div class="hv-own">' + [[f.openOrders + f.closedOrders, '张工单'], [f.customers, '个客户'], [f.charges, '笔待报价']].map(function (x) {
          return '<div class="hv-own-i"><div class="hv-own-n az-num">' + x[0] + '</div><div class="hv-own-l">' + x[1] + '</div></div>';
        }).join('') + '</div></div>' +
        '<div class="az-note">' + to.name + ' 已经收到通知；每张工单的动态里都记了一条「转接」。' + (s.disable ? from.name + ' 的账号已停用。' : '') + '</div></div>' +
        '<div class="az-foot"><div class="az-btn is-main" data-t="finish">完成</div></div></div>';
    }
    var what = parts.filter(function (p) { return p.on; }).map(function (p) { return p.count + p.unit + p.label; }).join('、');
    return '<div class="pg-handover">' + navBar('销售转接', true) + '<div class="hv-page">' +
      '<div class="az-sec">从谁那里转</div><div class="az-box"><div class="az-strip">' + avatar(from, 36) +
      '<div class="az-grow"><div class="az-nm">' + from.name + '</div><div class="az-sub">' + ownLine(f) + '</div></div></div></div>' +
      '<div class="az-sec">转接给谁</div><div class="az-box">' + cands.map(function (c, i) {
        return '<div class="az-opt hv-opt ' + (i === 0 ? 'is-first' : '') + ' ' + (s.toId === c.id ? 'is-on' : '') + '" data-t="to-' + c.id + '"><div class="az-radio hv-radio"></div>' + avatar(c, 34) +
          '<div class="az-grow"><div class="az-opt-a">' + c.name + '</div><div class="az-opt-b">' + ownLine(OWN[c.id]) + '</div></div></div>';
      }).join('') + '</div>' +
      '<div class="az-sec" data-t="parts">转接哪些<span class="az-sec-n">（默认全部）</span></div><div class="az-box hv-cks">' + parts.map(function (p) {
        return '<div class="az-ck hv-ck ' + (p.count ? '' : 'is-off') + '" data-t="part-' + p.key + '"><div class="az-ck-box ' + (p.on ? 'is-on' : '') + '">' + (p.on ? ico('check', '#FFFFFF', 14) : '') + '</div>' +
          '<div class="az-grow">' + p.label + '<span class="az-ck-sub">' + p.desc + '</span></div><span class="hv-ck-n az-num">' + p.count + '</span></div>';
      }).join('') + '</div>' +
      '<div class="az-sec">转完之后</div><div class="az-box"><div class="az-sw is-first"><div class="az-grow"><div class="az-sw-a">停用 ' + from.name + ' 的账号</div>' +
      '<div class="az-sw-b">离职时打开：他登录不了，工单记录都保留</div></div>' + sw(s.disable, false, 'sw-disable') + '</div></div>' +
      '<div class="az-note" data-t="note">转的是「这张单归哪位销售」：接手的人能看到并继续跟进，原来的人就看不到了；工单上的「建单人」不会变。转了之后没有一键撤回，要退回去只能反过来再转一次。</div>' +
      '</div>' +
      '<div class="az-foot"><div class="az-btn is-plain" data-t="cancel">取消</div><div class="az-btn is-main ' + (ready ? '' : 'is-off') + '" data-t="submit">确认转接</div></div></div>' +
      (s.modal ? WX.modal('转接给 ' + to.name, (what ? '把 ' + from.name + ' 名下的 ' + what + ' 转给 ' + to.name + '。' : '') + (s.disable ? '转完后停用 ' + from.name + ' 的账号。' : '') + '转了之后不能一键撤回。', '确认转接', '再想想') : '') + toastOf(s);
  });

  /* ---------- 工时 ---------- */
  function hoursText(min) { return (Math.round((min || 0) / 6) / 10).toFixed(1) + 'h'; }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  var WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  /** 12 月（到 8 号为止）每个工程师每天的现场分钟数。miss = 缺离场卡；sup = 主管补录 */
  var DEC = [
    { id: 4, name: '周明', orderCount: 3, days: [{ d: 1, min: 480 }, { d: 2, min: 510 }, { d: 3, min: 465 }, { d: 4, min: 420 }, { d: 7, min: 495 }] },
    { id: 5, name: '刘洋', orderCount: 2, days: [{ d: 1, min: 450 }, { d: 3, min: 480, sup: true }, { d: 4, min: 505 }, { d: 7, min: 0, miss: true }] },
    { id: 6, name: '赵磊', orderCount: 2, days: [{ d: 2, min: 360 }, { d: 3, min: 390 }, { d: 4, min: 300, sup: true }] }
  ];
  /** 11 月（整月）：周一到周五，每人每天 6～8.5 小时 */
  var NOV = DEC.map(function (e, k) {
    var days = [];
    for (var d = 2; d <= 30; d++) {
      var dow = (d - 1) % 7; // 2026-11-01 是周日
      if (dow === 0 || dow === 6 || (d * 3 + e.id) % 7 === 0) continue;
      days.push({ d: d, min: 360 + ((d * 37 + e.id * 11) % 6) * 30, sup: k === 2 && d === 12 });
    }
    return { id: e.id, name: e.name, orderCount: 6 + k, days: days };
  });
  function monthData(m) {
    var list = m === 11 ? NOV : DEC, dim = m === 11 ? 30 : 31;
    var rows = list.map(function (e) {
      var total = e.days.reduce(function (a, x) { return a + x.min; }, 0);
      var sup = e.days.filter(function (x) { return x.sup; }).length, miss = e.days.filter(function (x) { return x.miss; }).length;
      return {
        id: e.id, name: e.name, total: total, hours: hoursText(total), tripDays: e.days.length, orderCount: e.orderCount, supplement: sup, missing: miss,
        band: miss ? '有 ' + miss + ' 次缺离场卡，这几天没计工时' : (sup ? '有 ' + sup + ' 次是主管补录的' : (total ? '打卡齐全' : '这个月还没有到场记录')),
        bandClass: miss ? 'is-bad' : (sup ? 'is-warn' : (total ? 'is-ok' : 'is-none'))
      };
    });
    var min = [], missDay = [];
    for (var i = 0; i <= dim; i++) { min.push(0); missDay.push(false); }
    list.forEach(function (e) { e.days.forEach(function (x) { min[x.d] += x.min; if (x.miss) missDay[x.d] = true; }); });
    var max = Math.max.apply(null, min.concat([60])), bars = [];
    for (var d = 1; d <= dim; d++) {
      bars.push({ h: min[d] > 0 ? Math.max(8, Math.round(min[d] / max * 80)) : (missDay[d] ? 24 : 6), cls: missDay[d] ? 'is-miss' : (min[d] <= 0 ? 'is-none' : (min[d] >= max * 0.7 ? 'is-full' : '')) });
    }
    var sum = function (k) { return rows.reduce(function (a, r) { return a + r[k]; }, 0); };
    return { rows: rows, bars: bars, sum: { hours: hoursText(sum('total')).replace('h', ''), people: rows.length, trip: sum('tripDays'), supplement: sum('supplement'), missing: sum('missing') } };
  }
  function barsHtml(bars, cls) {
    return bars.map(function (b) { return '<div class="' + cls + ' ' + b.cls + '" style="height:' + (b.h / 2) + 'px"></div>'; }).join('');
  }

  /* 工时（pages/hours + components/hours-all）
   * 状态：month 11 | 12；sheet = pick | done；kind = hours | orders；picked 勾了哪几个人 { 4: true }；exporting 正在生成 */
  GUIDE.screen('ast-hours', function (s) {
    var month = s.month || 12, d = monthData(month), canNext = month < 12;
    var kind = s.kind || 'hours', picked = s.picked || {}, allPeople = !Object.keys(picked).length;
    var x = '<div class="az-sheet-x" data-t="sheet-x">' + ico('close', '#1D1D1F', 20) + '</div>';
    var pick = '<div class="az-mask"></div><div class="az-sheet"><div class="az-sheet-tt">导出数据' + x + '</div>' +
      '<div class="az-sheet-lb">导出什么</div><div class="az-sheet-box">' +
      [['hours', '工时表', '汇总、每日统计、按客户、异常，加原始打卡明细'], ['orders', '工单台账', '总览、按工程师、按建单人、按客户、收费明细，加原始台账']].map(function (k) {
        return '<div class="az-ck" data-t="kind-' + k[0] + '"><div class="az-ck-box is-round ' + (kind === k[0] ? 'is-on' : '') + '"></div><div class="hx-xi">' + ico('excel', '#1E7A3C', 22) + '</div>' +
          '<div class="az-grow">' + k[1] + '<span class="az-ck-sub">' + k[2] + '</span></div></div>';
      }).join('') + '</div>' +
      '<div class="az-sheet-lb">月份</div><div class="az-field" data-t="month-field"><span class="az-grow az-num">2026 年 ' + month + ' 月</span><span class="hx-hint">' + (kind === 'orders' ? '按建单日期' : '在上一页切换月份') + '</span></div>' +
      (kind === 'hours' ? '<div class="az-sheet-lb">谁的</div><div class="az-sheet-box" data-t="who">' +
        '<div class="az-ck hx-ck-ln" data-t="pick-all"><div class="az-ck-box ' + (allPeople ? 'is-on' : '') + '">' + (allPeople ? ico('check', '#FFFFFF', 14) : '') + '</div>全部工程师</div>' +
        d.rows.map(function (r) {
          return '<div class="az-ck" data-t="pick-' + r.id + '"><div class="az-ck-box ' + (picked[r.id] ? 'is-on' : '') + '">' + (picked[r.id] ? ico('check', '#FFFFFF', 14) : '') + '</div>' + r.name + '</div>';
        }).join('') + '</div>' : '') +
      '<div class="az-sheet-bt"><div class="az-btn is-plain" data-t="sheet-cancel">取消</div><div class="az-btn is-main ' + (s.exporting ? 'is-off' : '') + '" data-t="gen">' +
      (s.exporting ? '正在生成…' : ico('export', '#FFFFFF', 17) + '生成 Excel') + '</div></div></div>';
    var done = '<div class="az-mask"></div><div class="az-sheet"><div class="az-sheet-tt">已经生成' + x + '</div>' +
      '<div class="hx-file"><div class="hx-xls">' + ico('excel', '#1E7A3C', 40) + '</div><div class="az-grow"><div class="hx-file-a">' + (kind === 'hours' ? '工时表_' : '工单台账_') + '2026年' + month + '月.xlsx</div>' +
      '<div class="hx-file-b">和电脑后台导出的是同一份<span> · 21 KB</span></div></div></div>' +
      '<div class="hx-tip">手机上不能直接存到电脑。可以先打开看一眼，或者发到微信（比如发给「文件传输助手」），再在电脑微信里另存。</div>' +
      '<div class="az-sheet-bt"><div class="az-btn is-plain" data-t="open">打开看看</div><div class="az-btn is-main" data-t="share">' + ico('share-forward', '#FFFFFF', 17) + '发到微信</div></div></div>';
    return '<div class="pg-hours"><div class="page hours tabbar-space"><div class="page-pin"><div style="height:44px"></div>' +
      '<div class="head" style="height:44px"><div><div class="head-title">工时</div><div class="head-sub">所有工程师 · 只看不改</div></div></div></div>' +
      '<div class="cp-hours-all"><div class="hx"><div class="hx-pin" style="top:88px"><div class="hx-mo">' +
      '<div class="hx-arrow" data-t="prev">' + ico('arrow-left', '#1D1D1F', 16) + '</div><span class="hx-month az-num">2026 年 ' + month + ' 月</span>' +
      '<div class="hx-arrow ' + (canNext ? '' : 'is-off') + '" data-t="next">' + ico('right', canNext ? '#1D1D1F' : '#C7C7CC', 16) + '</div>' +
      '<div class="hx-ex" data-t="export">' + ico('excel', '#1E7A3C', 18) + '导出 Excel</div></div>' +
      '<div class="hx-sum" data-t="sum"><div class="hx-sum-top"><div><div class="hx-sum-lb">全组本月现场</div><div class="hx-big az-num">' + d.sum.hours + '<span class="hx-unit">h</span></div></div>' +
      '<div class="hx-bars">' + barsHtml(d.bars, 'hx-bar') + '</div></div>' +
      '<div class="hx-sum-ft"><div class="hx-sum-i"><span class="hx-sum-n az-num">' + d.sum.people + '</span>人</div><div class="hx-sum-i"><span class="hx-sum-n az-num">' + d.sum.trip + '</span>天出差</div>' +
      '<div class="hx-sum-i"><span class="hx-sum-n az-num">' + d.sum.supplement + '</span>次补录</div><div class="hx-sum-i ' + (d.sum.missing ? 'is-red' : '') + '"><span class="hx-sum-n az-num">' + d.sum.missing + '</span>次缺卡</div></div></div></div>' +
      d.rows.map(function (r) {
        return '<div class="az-card" data-t="row-' + r.id + '"><div class="az-card-hd">' + avatar(r, 40) + '<div class="az-grow"><div class="az-nm">' + r.name + '</div><div class="az-sub">点进去看每天的明细</div></div>' +
          '<div class="hx-h"><div class="hx-h-v az-num">' + r.hours + '</div>本月现场</div></div>' +
          '<div class="az-band ' + r.bandClass + '">' + r.band + '</div>' +
          kv([['出差', r.tripDays + ' 天', 'az-num'], ['工单', r.orderCount + ' 张', 'az-num'], ['补录', r.supplement, 'az-num'], ['缺卡', r.missing, 'az-num ' + (r.missing ? 'is-red' : '')]], true) + '</div>';
      }).join('') +
      '<div class="az-note hx-tail" data-t="tail">这里只能看。缺卡要售后主管补录后才会计入工时。</div>' +
      (s.sheet === 'pick' ? pick : s.sheet === 'done' ? done : '') +
      '</div></div></div></div>' + (s.sheet ? '' : tabbar('Assistant', 'hours')) + toastOf(s);
  });

  /* 一个工程师一个月的每日明细（pages/staff-hours）：刘洋 · 12 月 */
  GUIDE.screen('ast-staff-hours', function () {
    var e = DEC[1];
    var entries = {
      7: { customer: '南京衡远检测中心', arrive: '08:52', missing: true },
      4: { customer: '南京衡远检测中心', arrive: '09:10', leave: '17:35' },
      3: { customer: '杭州沐禾新材料有限公司', arrive: '09:00', leave: '17:00', sup: true, reason: '手机没电，离场时没打上卡' },
      1: { customer: '杭州沐禾新材料有限公司', arrive: '09:30', leave: '17:00' }
    };
    var total = e.days.reduce(function (a, x) { return a + x.min; }, 0), by = {}, bars = [];
    e.days.forEach(function (x) { by[x.d] = x; });
    var max = Math.max.apply(null, e.days.map(function (x) { return x.min; }).concat([60]));
    for (var d = 1; d <= 31; d++) {
      var x = by[d], min = x ? x.min : 0, miss = !!x && !!x.miss;
      bars.push({ h: min > 0 ? Math.max(8, Math.round(min / max * 80)) : (miss ? 24 : 6), cls: miss ? 'is-miss' : (min <= 0 ? 'is-none' : (min >= 480 ? 'is-full' : '')) });
    }
    var days = e.days.slice().sort(function (a, b) { return b.d - a.d; });
    return '<div class="pg-staff-hours">' + navBar(e.name + ' · 12 月', true) + '<div class="sh-page">' +
      '<div class="sh-sum"><div class="sh-top"><div><div class="sh-lb">本月现场</div><div class="sh-big az-num">' + hoursText(total).replace('h', '') + '<span class="sh-unit">h</span></div></div>' +
      '<div class="sh-bars">' + barsHtml(bars, 'sh-bar') + '</div></div>' +
      '<div class="sh-ft"><div class="sh-ft-i"><span class="sh-ft-n az-num">4</span>天出差</div><div class="sh-ft-i"><span class="sh-ft-n az-num">2</span>张工单</div>' +
      '<div class="sh-ft-i"><span class="sh-ft-n az-num">1</span>次补录</div><div class="sh-ft-i is-red"><span class="sh-ft-n az-num">1</span>次缺卡</div></div></div>' +
      '<div class="az-box sh-list" data-t="list">' + days.map(function (x, i) {
        var en = entries[x.d];
        return '<div class="sh-row ' + (i === 0 ? 'is-first' : '') + '" data-t="day-' + x.d + '"><div class="sh-dt"><div class="sh-dd az-num">' + pad2(x.d) + '</div>' + WEEK[(x.d + 1) % 7] + '</div>' +
          '<div class="az-grow"><div class="sh-a">' + en.customer + '</div><div class="sh-b az-num">' + en.arrive + ' 到场 – ' +
          (en.missing ? '<span class="sh-miss">没打离场卡</span>' : '<span>' + en.leave + ' 离场</span>') + (en.sup ? '<span>（主管补录）</span>' : '') + '</div>' +
          (en.sup ? '<div class="sh-b">补录原因：' + en.reason + '</div>' : '') + '</div>' +
          '<span class="sh-h az-num ' + (en.missing ? 'is-red' : '') + '">' + (en.missing ? '—' : hoursText(x.min)) + '</span></div>';
      }).join('') + '</div>' +
      '<div class="az-note" data-t="note">这里只能看。缺卡要售后主管补录后才会计入工时。</div></div></div>';
  });

  /* 我的（pages/me，总经理助理版）。状态：modal 退出登录的确认框 */
  GUIDE.screen('ast-me', function (s) {
    var perms = [
      [1, '审批注册申请，给新人定岗位和部门'], [1, '看人员名单，改岗位、部门，停用账号'], [1, '看所有人的工时，导出 Excel'], [1, '登录电脑后台（进去后和管理员一样）'],
      [0, '在小程序里看工单、指派、定价'], [0, '在小程序里补录缺卡']
    ];
    var mi = function (icon, t, x, key) {
      return '<div class="mi" data-t="mi-' + key + '">' + ico(icon, '#1D1D1F', 20) + '<span class="mi-t">' + t + '</span>' + (x ? '<span class="mi-x">' + x + '</span>' : '') + ico('right', '#8A8A8E', 16) + '</div>';
    };
    return '<div class="pg-me"><div class="page me tabbar-space"><div class="page-pin"><div style="height:44px"></div><div class="head" style="height:44px"><span class="head-title">我的</span></div></div>' +
      '<div class="sheet-body"><div class="az-card me-az"><div class="az-card-hd"><div class="avatar-btn">' + avatar(ME, 44) + '</div>' +
      '<div class="az-grow"><div class="az-nm">' + ME.name + '</div><div class="az-sub az-num">138****0002</div></div><span class="az-rb is-Assistant">总经理助理</span></div>' +
      '<div class="az-band is-ok">账号在用 · 可以审批注册</div>' + kv([['部门', '总经办'], ['岗位', '总经理助理']], true) + '</div>' +
      '<div class="gt" data-t="perm-title">我的权限</div><div class="ban g me-perm" data-t="perm">' + perms.map(function (p) {
        return '<div class="me-perm-i ' + (p[0] ? '' : 'is-no') + '"><div class="me-perm-ic">' + ico(p[0] ? 'check' : 'close', p[0] ? '#1E7A3C' : '#AEAEB2', 12) + '</div><span>' + p[1] + '</span></div>';
      }).join('') + '</div>' +
      '<div class="gt">设置</div><div class="ban g" data-t="settings">' +
      mi('bell', '通知', '没有新通知', 'inbox') + mi('sliders', '提醒设置', '已开启', 'notices') + mi('camera', '更换头像', '相册 / 拍照', 'avatar') +
      mi('lock', '修改密码', '', 'password') + mi('shield', '用户隐私保护指引', '', 'privacy') + mi('info', '当前版本', '2.27.0', 'version') + '</div>' +
      '<div class="foot-note">登录账号是你的手机号。忘记密码请联系售后主管在电脑后台重置。姓名、角色和手机号由主管维护。</div>' +
      '<div class="logout-btn" data-t="logout">退出登录</div></div></div></div>' + tabbar('Assistant', 'me') +
      (s.modal ? WX.modal('退出登录', '退出后需要重新输入手机号和密码登录，这部手机也不再收到工单提醒。', '退出', null, '#C81E2B') : '');
  });
})();
