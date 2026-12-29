/**
 * 接口层：与 docs/API.md 一一对应。
 * 所有函数返回 Promise<data>（已解包 {code,message,data}），出错 reject ApiError {code,message,httpStatus,data}。
 * 最后一个参数 opts 可选，透传给 request：{ silent?:boolean, loading?:boolean|string }。
 *
 * 常用类型（详见 API.md「公共 DTO」）：
 * @typedef {{id:number,name:string,surname:string,avatarUrl:?string,role:'Engineer'|'Sales'|'Supervisor'}} UserBrief
 * @typedef {UserBrief & {roleName:string,department:string,phoneMasked:string,phone:string}} User
 * @typedef {{id:number,url:string,category:string,mimeType:string,createdAt:string,name:string,size:number,kind:'Image'|'Video'|'Document',ext:string}} FileDto
 * @typedef {FileDto & {source:'Attachment'|'OrderPhoto',sourceLabel:string,restricted:boolean,uploader:?UserBrief,canDelete:boolean,canToggleRestricted:boolean,
 *   attachmentType:'Sat'|'RepairForm'|'Other',attachmentTypeLabel:string,attachmentTypeShort:string,canChangeType:boolean}} AttachmentDto
 *   v1.2 工单附件；restricted = 仅销售和主管可见（工程师从任何接口都拿不到）；v1.3 attachmentType = 附件类别
 * @typedef {{seq:number,name:string,sn:string,model:string,title:string}} DeviceDto  v1.3 工单的一台设备；三项没填的为 ''
 * @typedef {{id:number,orderId:number,status:'Pending'|'Accepted'|'Rejected'|'Cancelled'|'Expired',statusText:string,from:UserBrief,to:UserBrief,
 *   reason:string,createdAt:string,decidedAt:?string,decidedBy:?UserBrief,reply:?string,text:string}} TransferDto
 *   v1.3 转交；text 为可直接展示的一句话；能不能接手 / 拒绝 / 撤回只看 OrderDetail.actions
 * @typedef {Object} OrderListItem  id, orderNo, status, urgency, serviceType, problemType, customerName, city, region,
 *   projectNo:?string（旧单为 null）, deviceText（设备汇总文字，永不为空；列表、标题一律显示它）,
 *   deviceModel, deviceSn（仅保留给旧客户端，v1.3 不再读）, symptom, price:?number, priceSet:?boolean（工程师恒为 null）, assignee:?UserBrief（负责人）,
 *   assistants:UserBrief[], myRole:?('Lead'|'Assistant'|'Former'), myExitText:?('已转交'|'已改派')（仅 Former）,
 *   pendingTransfer:?TransferDto（本单待确认的转交）, myMinutes:?number, myOnSiteSince:?string, creator:UserBrief,
 *   createdAt, claimedAt, appointmentTime, submittedAt, closedAt, totalMinutes（所有人合计）, onSiteSince, lastArriveTime,
 *   issues:string[], progressStep:number(0-5), holdReasonType, holdText, holdFromStatus, pendingRequestCount, factoryText
 * @typedef {Object} OrderDetail  OrderListItem + source, contactName, contactPhone, address, latitude, longitude,
 *   devices:DeviceDto[], satSigned（是否已完成 SAT）, satDate（'yyyy-MM-dd' | 旧数据 'yyyy-MM' | ''）, satText, satDateLabel,
 *   canEditSat:boolean, transfers:TransferDto[], readOnlyText:?string（当前用户已退出本单时非 null）,
 *   productStage, faultTime, customerTried, siteEnvironment, customerRequest, holdReason(=holdText),
 *   priceSetAt, priceSuggestion:?{id,amount,note,by:UserBrief,createdAt,pending}, hold:?{reasonType,reasonText,note,text,fromStatus,at,by},
 *   requests:RequestDto[], participants:ParticipantDto[], factory:?{nodes:FactoryNodeDto[]}, closeBlockedReason:?string,
 *   closeHints:string[], completion, files{orderPhotos,punchPhotos,processPhotos,signatures,factoryPhotos},
 *   punches:PunchDto[], logs:StatusLogDto[]（含 kind）, issueDetails[]（含 engineer）, actions:string[],
 *   v1.2：attachments:AttachmentDto[]（当前用户可见的附件）, canAddAttachment:boolean, canRestrictAttachment:boolean,
 *   attachmentLimit:number(50), attachmentRemaining:number（files.orderPhotos 仅保留给 v1.1 客户端，v1.2 不再读）
 * @typedef {Object} RequestDto  id, orderId, type:'Hold'|'AddAssistant', status, requester:UserBrief, createdAt, reasonType,
 *   reasonText, note, text, engineer:?UserBrief, decider, decidedAt, reply, canDecide:boolean, canCancel:boolean
 * @typedef {{user:UserBrief,role:'Lead'|'Assistant'|'Former',totalMinutes:number,onSiteSince:?string,missingPunch:boolean,
 *   exitText:?('已转交'|'已改派'),exitedAt:?string}} ParticipantDto  exitText / exitedAt 只有带退出记录的 Former 有值
 * @typedef {Object} FactoryNodeDto  node, label, state:'done'|'current'|'todo'|'skipped', recorded, time, operator:?UserBrief,
 *   courier, trackingNo, note, photos:FileDto[], canRecord:boolean, canEdit:boolean
 * @typedef {Object} PunchDto  id, orderId, engineer, kind, time, latitude, longitude, address, distanceMeters, outOfRange,
 *   photo:?FileDto, isSupplement, supplementBy, supplementReason, supplementAt, pairMinutes
 * @typedef {{token:?string,user:?User,needBind:boolean,bindTicket?:string}} LoginResult
 */
const http = require('../utils/request.js');

const get = http.get;
const post = http.post;
const put = http.put;

/* ---------------- 1. 认证 ---------------- */
const auth = {
  /**
   * POST /api/auth/login
   * @param {string} code wx.login 返回的 code
   * @returns {Promise<LoginResult>} 已绑定 {token,user,needBind:false}；未绑定 {needBind:true,bindTicket}
   */
  login(code, opts) {
    return post('/api/auth/login', { code: code }, Object.assign({ auth: false }, opts));
  },
  /**
   * POST /api/auth/bind 手机号快速验证后绑定
   * @param {string} bindTicket login 返回的票据（10 分钟有效）
   * @param {string} phoneCode getPhoneNumber 回调 e.detail.code
   * @returns {Promise<LoginResult>} 错误：40401 未找到账号；40900 已绑定其他微信
   */
  bind(bindTicket, phoneCode, opts) {
    return post('/api/auth/bind', { bindTicket: bindTicket, phoneCode: phoneCode }, Object.assign({ auth: false }, opts));
  },
  /**
   * POST /api/auth/account-login（v1.5）手机号 + 密码登录
   * @param {string} phone
   * @param {string} password
   * @param {string} code wx.login 的 code，可为空串；有则顺带把当前微信绑到账号上（订阅消息用）
   * @returns {Promise<LoginResult>} 错误：40310 账号审核中；40311 注册被驳回（message 含原因）；40300 已停用；40000 手机号或密码错误 / 尝试过多
   */
  accountLogin(phone, password, code, opts) {
    return post('/api/auth/account-login', { phone: phone, password: password, code: code || '' }, Object.assign({ auth: false }, opts));
  },
  /**
   * POST /api/auth/register（v1.5）提交注册申请，等主管在电脑后台审批
   * @param {{name:string,phone:string,password:string,code:string}} body code 为 wx.login 的 code（必填）
   * @returns {Promise<{status:'Pending',message:string}>} 错误：40900 手机号已有账号 / 已在审批中；40000 校验不通过或提交过于频繁
   */
  /** v2.28 GET /api/auth/branches 启用的分公司 [{id,name}]（公开；注册、建单、审批时选分公司用）。还没分公司时是空数组 */
  branches(opts) {
    // 登录后带上身份（测试账号拿到的是测试分公司）；注册页没登录，传 auth: false，只拿到正式的分公司
    return get('/api/auth/branches', null, opts);
  },
  register(body, opts) {
    return post('/api/auth/register', body, Object.assign({ auth: false }, opts));
  },
  /**
   * GET /api/auth/subscribe（v1.8，无需登录）注册页要申请订阅的「审批结果通知」模板
   * @returns {Promise<{enabled:boolean,templateIds:string[]}>} 后端没配模板时 enabled=false
   */
  subscribeConfig(opts) {
    return get('/api/auth/subscribe', null, Object.assign({ auth: false }, opts));
  }
};

/* ---------------- 2. 我的 ---------------- */
const me = {
  /**
   * GET /api/me
   * @returns {Promise<{user:User,monthMinutes:number,activeOrderCount:number,monthTripDays:number}>}
   */
  get(opts) {
    return get('/api/me', null, opts);
  },
  /**
   * PUT /api/me/avatar
   * @param {number} fileId 先用 files.upload(path,'Avatar') 上传得到
   * @returns {Promise<User>}
   */
  setAvatar(fileId, opts) {
    return put('/api/me/avatar', { fileId: fileId }, opts);
  },
  /**
   * GET /api/me/subscribe（v1.4）微信订阅消息「工单提醒」配置；任何已登录角色可调
   * @returns {Promise<{enabled:boolean,templateIds:string[]}>} 后端未配置模板时 enabled=false、templateIds=[]
   *   页面不要直接调，统一走 utils/subscribe.js
   */
  getSubscribeConfig(opts) {
    return get('/api/me/subscribe', null, opts);
  },
  /**
   * GET /api/me/notices（v2.2）提醒设置：我用得上的几类微信提醒，各自开着还是关着
   * @returns {Promise<{enabled:boolean,items:Array<{key:string,name:string,desc:string,on:boolean}>}>}
   */
  notices(opts) {
    return get('/api/me/notices', null, opts);
  },
  /**
   * GET /api/me/inbox（v2.6）站内提醒（铃铛）：最近 50 条 + 未读数
   * @returns {Promise<{unread:number,items:Array<{id,orderId,title,content,orderNo,customer,createdAt,read:boolean}>}>}
   */
  inbox(opts) {
    return get('/api/me/inbox', null, opts);
  },
  /** GET /api/me/inbox/unread（v2.6）只要未读数 → {unread} */
  inboxUnread(opts) {
    return get('/api/me/inbox/unread', null, opts);
  },
  /** POST /api/me/inbox/read（v2.6）全部标成已读 */
  inboxRead(opts) {
    return post('/api/me/inbox/read', null, opts);
  },
  /** PUT /api/me/notices（v2.2）打开 / 关掉一类提醒，返回最新的整份设置 */
  setNotice(key, on, opts) {
    return put('/api/me/notices', { key: key, on: on }, opts);
  },
  /**
   * PUT /api/me/password 修改自己的密码
   * @param {string} oldPassword 原密码（账号还没设过密码时可空）
   * @param {string} newPassword 至少 8 位，同时含字母和数字
   * @returns {Promise<User>}
   */
  changePassword(oldPassword, newPassword, opts) {
    return put('/api/me/password', { oldPassword: oldPassword, newPassword: newPassword }, opts);
  },
  /** POST /api/me/logout（v1.5）退出登录：解除微信绑定，不再往这个微信发提醒 */
  logout(opts) {
    return post('/api/me/logout', {}, opts);
  }
};

/* ---------------- 3. 文件 ---------------- */
const files = {
  /**
   * POST /api/files（multipart）
   * @param {string} filePath 本地临时文件
   * @param {'OrderPhoto'|'PunchPhoto'|'ProcessPhoto'|'Signature'|'Avatar'|'FactoryReceivePhoto'|'FactoryShipPhoto'|'FactorySignPhoto'|'Attachment'} category
   *   工单附件（建单时与建单后）一律传 'Attachment'
   * @param {{silent?:boolean,loading?:boolean|string,fileName?:string,timeout?:number,onProgress?:function(number):void,onTask?:function(Object):void}} [opts]
   *   v1.2：fileName 原始文件名（wx.chooseMessageFile 的 name；相册 / 相机选的不传）、timeout（默认 60000）、onProgress(percent)
   * @returns {Promise<FileDto>}
   */
  upload(filePath, category, opts) {
    return http.uploadFile(filePath, category, opts);
  },
  /**
   * GET /api/files/{id}/download 的路径（需 Authorization 头；配合 http.download 使用）
   * @param {number} id 文件 id
   * @returns {string}
   */
  downloadPath(id) {
    return '/api/files/' + id + '/download';
  }
};

/* ---------------- 4. 工单 ---------------- */
const orders = {
  /**
   * GET /api/orders/hall 工单大厅（Pending）
   * @param {'all'|'urgent'|'onsite'|'remote'} [filter='all']
   * @returns {Promise<{items:OrderListItem[],counts:{all:number,urgent:number,onsite:number,remote:number}}>}
   */
  hall(filter, opts) {
    return get('/api/orders/hall', { filter: filter || 'all' }, opts);
  },
  /**
   * GET /api/orders/mine 工程师本人负责、协助或已退出（已转交 / 已改派）的工单（每项带 myRole）
   * @param {'doing'|'check'|'closed'|'former'|'all'} [group='doing'] former = 本人已退出的工单（v1.3）
   * @returns {Promise<{items:OrderListItem[],counts:{doing:number,check:number,closed:number,former:number,all:number}}>}
   */
  mine(group, opts, kind) {
    // v2.4 kind：'Repair' 维修工单 / 'Install' 安装调试；counts 里多 repair / install 两个数（不受 kind 影响）
    return get('/api/orders/mine', Object.assign({ group: group || 'doing' }, kind ? { kind: kind } : {}), opts);
  },
  /**
   * GET /api/orders/created 本人创建的工单（不含作废）
   * @param {'all'|'wait'|'doing'|'check'|'closed'} [group='all']
   * @returns {Promise<{items:OrderListItem[],counts:{all:number,wait:number,doing:number,check:number,closed:number}}>}
   */
  created(group, opts) {
    return get('/api/orders/created', { group: group || 'all' }, opts);
  },
  /**
   * GET /api/orders 全部工单（Sales/Supervisor）
   * @param {{status?:string,keyword?:string,issue?:string,assigneeId?:number,serviceType?:string,from?:string,to?:string,
   *   priceSet?:boolean,pendingRequest?:boolean,page?:number,pageSize?:number}} [params]
   *   status 为空 = 全部（不含 Voided）；from/to 为 yyyy-MM-dd；priceSet 按是否已定价过滤；pendingRequest=true 只看有待审批申请的
   * @returns {Promise<{items:OrderListItem[],total:number,page:number,pageSize:number,counts:Object<string,number>}>}
   *   counts 键：all, Pending, Accepted, InProgress, OnHold, Submitted, Closed（只受 keyword 影响）
   */
  list(params, opts) {
    return get('/api/orders', Object.assign({ page: 1, pageSize: 20 }, params), opts);
  },
  /**
   * GET /api/orders/recent-customers 最近客户（最多 5 个）
   * @returns {Promise<Array<{customerName,contactName,contactPhone,address,latitude,longitude,devices:Array<{name,sn,model}>,
   *   deviceModel,deviceSn,satDate,satSigned,projectNo}>>}  v1.3：devices = 该客户最近一张工单的设备清单
   */
  recentCustomers(opts) {
    return get('/api/orders/recent-customers', null, opts);
  },
  /**
   * GET /api/orders/{id}
   * @param {number} id
   * @returns {Promise<OrderDetail>} actions 决定可显示的按钮
   */
  detail(id, opts) {
    return get('/api/orders/' + id, null, opts);
  },
  /**
   * POST /api/orders 新建工单
   * @param {Object} body 字段见 API.md：source, problemType, urgency, serviceType, customerName, contactName, contactPhone,
   *   address, latitude, longitude, projectNo（必填）, devices:[{name,sn,model}]（选填，可为 []）, satSigned（必填：是否已完成 SAT）,
   *   satDate('yyyy-MM-dd' | ''，选填：SAT 完成时间 / 发货时间）, faultTime, symptom,
   *   customerTried, siteEnvironment, customerRequest, attachments:[{fileId:number,restricted?:boolean,type?:'Sat'|'RepairForm'|'Other'}]
   *   （v1.3 起不再传 deviceModel / deviceSn；v1.2 起用 attachments，不再传 photoFileIds；v1.1 起不含 price，定价由主管在详情操作）
   * @returns {Promise<OrderDetail>}
   */
  create(body, opts) {
    return post('/api/orders', body, opts);
  },
  /**
   * POST /api/orders/{id}/share-sales（v2.26）把售后建的工单分享给一位销售；salesId 传 null = 取消分享。
   * 建单人、负责工程师、售后主管可用。@returns {Promise<OrderDetail>}
   */
  shareSales(id, salesId, opts) {
    return post('/api/orders/' + id + '/share-sales', { salesId: salesId || null }, opts);
  },
  /**
   * POST /api/orders/{id}/claim 认领（Engineer）；已被认领 → 40900
   * @returns {Promise<OrderDetail>}
   */
  claim(id, opts) {
    return post('/api/orders/' + id + '/claim', {}, opts);
  },
  /**
   * POST /api/orders/{id}/appointment 预约上门时间
   * @param {number} id
   * @param {string} appointmentTime 'yyyy-MM-ddTHH:mm:ss'（可用 format.toApiTime(date)）
   * @returns {Promise<OrderDetail>}
   */
  appoint(id, appointmentTime, opts) {
    return post('/api/orders/' + id + '/appointment', { appointmentTime: appointmentTime }, opts);
  },
  /**
   * POST /api/orders/{id}/start 开始处理（远程单，Accepted → InProgress；返厂单改为记录「工厂收货」）
   * @returns {Promise<OrderDetail>}
   */
  start(id, opts) {
    return post('/api/orders/' + id + '/start', {}, opts);
  },
  /**
   * POST /api/orders/{id}/complete 提交完工
   * @param {number} id
   * @param {{faultCause:string,solution:string,partsReplaced:string,runStatus:'Normal'|'Observe'|'NotRecovered',processPhotoIds:number[],signaturePhotoIds:number[]}} body
   * @returns {Promise<OrderDetail>}
   */
  complete(id, body, opts) {
    return post('/api/orders/' + id + '/complete', body, opts);
  },
  /**
   * POST /api/orders/{id}/assign 指派 / 改派（Supervisor）
   * @param {number} id
   * @param {number} engineerId 负责人
   * @param {?number[]} [assistantIds] 协助人最终全集；省略 / null = 不调整协助人；[] = 清空
   * @returns {Promise<OrderDetail>}
   */
  assign(id, engineerId, assistantIds, opts) {
    // 兼容旧调用 assign(id, engineerId, opts)
    if (assistantIds && !Array.isArray(assistantIds) && opts === undefined) {
      opts = assistantIds;
      assistantIds = null;
    }
    const body = { engineerId: engineerId };
    if (Array.isArray(assistantIds)) body.assistantIds = assistantIds;
    return post('/api/orders/' + id + '/assign', body, opts);
  },
  /**
   * POST /api/orders/{id}/assistants 调整协助人（Supervisor；Accepted / InProgress / OnHold）
   * @param {number} id
   * @param {number[]} engineerIds 协助人最终全集，[] = 清空，最多 5 人
   * @returns {Promise<OrderDetail>}
   */
  setAssistants(id, engineerIds, opts) {
    return post('/api/orders/' + id + '/assistants', { engineerIds: engineerIds || [] }, opts);
  },
  /**
   * POST /api/orders/{id}/assistant-requests 负责人申请添加协助人（Engineer）
   * @param {number} id
   * @param {number} engineerId 目标工程师
   * @param {string} [note] 说明，≤ 200 字
   * @returns {Promise<OrderDetail>}
   */
  requestAssistant(id, engineerId, note, opts) {
    return post('/api/orders/' + id + '/assistant-requests', { engineerId: engineerId, note: note || null }, opts);
  },
  /**
   * POST /api/orders/{id}/delete 删除工单（v2.30）
   * 详情里 deleteMode = 'direct' 直接删（返回的 deleted = true）；'request' 变成一条申请，等售后主管同意
   * @param {string} [reason] 详情 deleteNeedsReason = true 时必填
   * @returns {Promise<OrderDetail>}
   */
  deleteOrder(id, reason, opts) {
    return post('/api/orders/' + id + '/delete', { reason: reason || '' }, opts);
  },
  /**
   * POST /api/orders/{id}/void 作废（Supervisor，Pending/Accepted）
   * @param {number} id
   * @param {string} reason
   * @returns {Promise<OrderDetail>}
   */
  void(id, reason, opts) {
    return post('/api/orders/' + id + '/void', { reason: reason || '' }, opts);
  },
  /**
   * POST /api/orders/{id}/hold 暂停搁置（Supervisor，Accepted / InProgress）
   * @param {number} id
   * @param {'WaitCustomer'|'WaitParts'|'WaitThirdParty'|'Other'} reasonType
   * @param {string} [note] 说明，Other 时必填，≤ 200 字
   * @returns {Promise<OrderDetail>}
   */
  hold(id, reasonType, note, opts) {
    return post('/api/orders/' + id + '/hold', { reasonType: reasonType, note: note || null }, opts);
  },
  /**
   * POST /api/orders/{id}/hold-requests 负责人申请暂停（Engineer）；已有待审批申请 → 40900
   * @param {number} id
   * @param {'WaitCustomer'|'WaitParts'|'WaitThirdParty'|'Other'} reasonType
   * @param {string} [note]
   * @returns {Promise<OrderDetail>}
   */
  /**
   * POST /api/orders/{id}/escalate-requests（v2.0）负责工程师申请升级服务方式，需主管同意。
   * 远程 → 上门 / 返厂；上门 → 返厂。同意后工单改服务方式并回到「待启动」，原有记录、打卡、工时保留。
   * @param {'Onsite'|'Factory'} target @param {string} reason 升级原因（必填） @param {string} findings 已排查情况（必填）
   * @returns {Promise<OrderDetail>} requests 里多一条 type='Escalate' 的申请（targetServiceType、text）
   */
  requestEscalate(id, target, reason, findings, extra, opts) {
    // extra：转上门而工单还没有地址时带 { address, latitude, longitude }，否则传 null
    return post('/api/orders/' + id + '/escalate-requests',
      Object.assign({ targetServiceType: target, reason: reason, findings: findings }, extra || {}), opts);
  },
  /**
   * POST /api/orders/{id}/work-logs（v2.1）写 / 改今天的工作内容（负责人或协助人；同一天再写 = 改）
   * @returns {Promise<OrderDetail>} workLogs:[{id,date,content,engineer,createdAt,updatedAt,canEdit}], canWriteWorkLog, myTodayWorkLog
   */
  saveWorkLog(id, content, opts) {
    return post('/api/orders/' + id + '/work-logs', { content: content }, opts);
  },
  /**
   * v2.2 收费确认：工程师判断 → 销售报价 → 销售总监审核 → 售后主管确认。四个接口都返回 OrderDetail，
   * 其中 charge:{status:'None'|'Quoting'|'DirectorReview'|'SupervisorConfirm'|'Confirmed'|'Free',statusText,pending,reason,
   *   amount,quoteNote,paid,paidText,directorNote,supervisorNote,returnNote,requester,sales,director,
   *   steps:[{title,done,current,who,time,note}],fixedSales,canDecide,canQuote,canReview,canConfirm}
   * 工程师拿不到 amount / quoteNote / directorNote。
   */
  /** POST /api/orders/{id}/charge/decide 负责工程师：charge=false 不收费；true 要收费（reason 必填，不是销售提的单还要 salesId） */
  decideCharge(id, charge, reason, salesId, opts) {
    return post('/api/orders/' + id + '/charge/decide', { charge: charge, reason: reason || null, salesId: salesId || null }, opts);
  },
  /** POST /api/orders/{id}/charge/quote 销售报价；free=true 改成不收费 */
  quoteCharge(id, amount, note, free, opts) {
    return post('/api/orders/' + id + '/charge/quote', { amount: amount, note: note || null, free: !!free }, opts);
  },
  /** POST /api/orders/{id}/charge/review 销售总监：approve=true 要带 paid；false = 退回销售（note 必填） */
  reviewCharge(id, approve, paid, note, opts) {
    return post('/api/orders/' + id + '/charge/review', { approve: approve, paid: paid, note: note || null }, opts);
  },
  /** POST /api/orders/{id}/charge/confirm 售后主管：approve=false = 退回（note 必填） */
  confirmCharge(id, approve, note, opts) {
    return post('/api/orders/' + id + '/charge/confirm', { approve: approve, note: note || null }, opts);
  },
  /**
   * GET /api/orders/delete-todos 等我（销售主管）审批的删除申请（v2.30；其他人恒为空）
   * @returns {Promise<Array<{orderId:number,requestId:number,title:string,urgent:boolean,subtitle:string}>>}
   */
  deleteTodos(opts) {
    return get('/api/orders/delete-todos', null, opts);
  },
  /**
   * GET /api/orders/charge-todos 等我处理的收费确认（工程师恒为空）
   * @returns {Promise<Array<{orderId:number,orderNo:string,customerName:string,urgent:boolean,step:'Quote'|'Review'|'Confirm',text:string}>>}
   */
  chargeTodos(opts) {
    return get('/api/orders/charge-todos', null, opts);
  },
  /**
   * POST /api/orders/{id}/supplement-requests（v2.32）工程师给自己的缺卡申请补卡，售后主管审批。
   * body: { arrivePunchId, time:'yyyy-MM-ddTHH:mm:ss', reason }；同意后按这个时间补一条离场卡，驳回保持缺卡。
   * @returns {Promise<OrderDetail>} requests 里多一条 type='SupplementPunch' 的申请（punchId、arriveTime、leaveTime、text）
   */
  requestSupplement(id, body, opts) {
    return post('/api/orders/' + id + '/supplement-requests', body, opts);
  },
  requestHold(id, reasonType, note, opts) {
    return post('/api/orders/' + id + '/hold-requests', { reasonType: reasonType, note: note || null }, opts);
  },
  /**
   * POST /api/orders/{id}/requests/{requestId}/approve 同意申请（Supervisor；暂停 / 协助人共用）
   * @returns {Promise<OrderDetail>}
   */
  approveRequest(id, requestId, opts) {
    return post('/api/orders/' + id + '/requests/' + requestId + '/approve', {}, opts);
  },
  /**
   * POST /api/orders/{id}/requests/{requestId}/reject 驳回申请（Supervisor）
   * @param {number} id
   * @param {number} requestId
   * @param {string} [reply] 回复，选填，≤ 200 字
   * @returns {Promise<OrderDetail>}
   */
  rejectRequest(id, requestId, reply, opts) {
    return post('/api/orders/' + id + '/requests/' + requestId + '/reject', { reply: reply || null }, opts);
  },
  /**
   * POST /api/orders/{id}/requests/{requestId}/cancel 申请人撤回（Engineer）
   * @returns {Promise<OrderDetail>}
   */
  cancelRequest(id, requestId, opts) {
    return post('/api/orders/' + id + '/requests/' + requestId + '/cancel', {}, opts);
  },
  /**
   * POST /api/orders/{id}/price 定价 / 改价（Supervisor）
   * @param {number} id
   * @param {number} price 0 = 保内免费
   * @returns {Promise<OrderDetail>}
   */
  setPrice(id, price, opts) {
    return post('/api/orders/' + id + '/price', { price: price }, opts);
  },
  /**
   * POST /api/orders/{id}/price-suggestions 价格建议（Sales）
   * @param {number} id
   * @param {number} amount
   * @param {string} [note] 备注，≤ 200 字
   * @returns {Promise<OrderDetail>}
   */
  suggestPrice(id, amount, note, opts) {
    return post('/api/orders/' + id + '/price-suggestions', { amount: amount, note: note || null }, opts);
  },
  /**
   * POST /api/orders/{id}/factory-nodes 记录 / 更正返厂节点（服务端按角色判权）
   * @param {number} id
   * @param {{node:'CustomerShipped'|'FactoryReceived'|'ShippedBack'|'CustomerSigned',courier?:string,trackingNo?:string,note?:string,photoIds?:number[]}} body
   *   photoIds 为该节点照片的最终全集
   * @returns {Promise<OrderDetail>}
   */
  factoryNode(id, body, opts) {
    return post('/api/orders/' + id + '/factory-nodes', body, opts);
  },
  /**
   * POST /api/orders/{id}/resume 恢复处理（Supervisor，OnHold → 暂停前的状态）
   * @returns {Promise<OrderDetail>}
   */
  resume(id, opts) {
    return post('/api/orders/' + id + '/resume', {}, opts);
  },
  /**
   * POST /api/orders/{id}/reject 退回处理中（Supervisor，Submitted → InProgress）
   * @param {number} id
   * @param {string} reason
   * @returns {Promise<OrderDetail>}
   */
  reject(id, reason, opts) {
    return post('/api/orders/' + id + '/reject', { reason: reason || '' }, opts);
  },
  /**
   * POST /api/orders/{id}/close 确认闭环（Supervisor）；note = 备注（选填，≤200 字，写进状态记录）；有缺卡 → 40900「请先补录缺卡」；未定价 → 40900「请先设置服务价格（保内填 0）」
   * @returns {Promise<OrderDetail>}
   */
  close(id, note, opts) {
    return post('/api/orders/' + id + '/close', { note: note || '' }, opts);
  },
  /**
   * POST /api/orders/{id}/attachments 添加附件（v1.2；服务端按建单人 / 负责人 / 协助人 / 主管判权；v1.3 起已闭环也能添加）
   * @param {number} id
   * @param {Array<{fileId:number,restricted?:boolean,type?:'Sat'|'RepairForm'|'Other'}>} attachments
   *   先用 files.upload(path,'Attachment') 上传得到 fileId；type = 附件类别，省略 = Other
   * @returns {Promise<OrderDetail>}
   */
  addAttachments(id, attachments, opts) {
    return post('/api/orders/' + id + '/attachments', { attachments: attachments || [] }, opts);
  },
  /**
   * POST /api/orders/{id}/attachments/{fileId}/delete 删除附件（v1.2；上传人本人或主管）
   * @returns {Promise<OrderDetail>}
   */
  deleteAttachment(id, fileId, opts) {
    return post('/api/orders/' + id + '/attachments/' + fileId + '/delete', {}, opts);
  },
  /**
   * POST /api/orders/{id}/attachments/{fileId}/restricted 切换「仅销售和主管可见」（v1.2；Supervisor）
   * @param {number} id
   * @param {number} fileId
   * @param {boolean} restricted
   * @returns {Promise<OrderDetail>}
   */
  setAttachmentRestricted(id, fileId, restricted, opts) {
    return post('/api/orders/' + id + '/attachments/' + fileId + '/restricted', { restricted: !!restricted }, opts);
  },
  /**
   * POST /api/orders/{id}/attachments/{fileId}/type 修改附件类别（v1.3；上传人本人或主管）
   * @param {number} id
   * @param {number} fileId
   * @param {'Sat'|'RepairForm'|'Other'} type
   * @returns {Promise<OrderDetail>}
   */
  setAttachmentType(id, fileId, type, opts) {
    return post('/api/orders/' + id + '/attachments/' + fileId + '/type', { type: type }, opts);
  },
  /**
   * POST /api/orders/{id}/sat 修改「是否已完成 SAT」与对应时间（v1.3；建单人 / 负责人 / 主管，两项整体覆盖）
   * @param {number} id
   * @param {boolean} satSigned 是否已完成 SAT
   * @param {string} [satDate] 'yyyy-MM-dd'；'' = 清空
   * @returns {Promise<OrderDetail>}
   */
  /**
   * POST /api/orders/{id}/devices 修改设备资料（v2.29）
   * 详情里 deviceEdit = 'direct' 的人直接生效；'request' 的人变成一条申请，等售后主管同意（这时 note = 修改原因，必填）
   * @param {{projectNo:string, devices:Array<{name:string, sn:string, model:string}>, note?:string}} body 整份设备清单
   * @returns {Promise<OrderDetail>}
   */
  editDevices(id, body, opts) {
    return post('/api/orders/' + id + '/devices', body, opts);
  },
  setSat(id, satSigned, satDate, opts) {
    return post('/api/orders/' + id + '/sat', { satSigned: satSigned, satDate: satDate || '' }, opts);
  },
  /**
   * POST /api/orders/{id}/transfers 发起转交（v1.3；负责工程师，Accepted / InProgress / OnHold）
   * @param {number} id
   * @param {number} engineerId 接手人（启用中的工程师，不能是自己）
   * @param {string} reason 转交原因，必填，≤ 200 字
   * @returns {Promise<OrderDetail>}
   */
  transfer(id, engineerId, reason, opts) {
    return post('/api/orders/' + id + '/transfers', { engineerId: engineerId, reason: reason || '' }, opts);
  },
  /**
   * POST /api/orders/{id}/transfers/{transferId}/accept 确认接手（v1.3；接手人）
   * @returns {Promise<OrderDetail>} 此时当前用户已是负责人
   */
  acceptTransfer(id, transferId, opts) {
    return post('/api/orders/' + id + '/transfers/' + transferId + '/accept', {}, opts);
  },
  /**
   * POST /api/orders/{id}/transfers/{transferId}/reject 拒绝接手（v1.3；接手人）
   * @param {number} id
   * @param {number} transferId
   * @param {string} [reply] 拒绝理由，选填，≤ 200 字
   * @returns {Promise<?OrderDetail>} 拒绝后仍能查看该工单 → 最新详情；否则 **null**（已无查看权，要离开详情页）
   */
  rejectTransfer(id, transferId, reply, opts) {
    return post('/api/orders/' + id + '/transfers/' + transferId + '/reject', { reply: reply || null }, opts);
  },
  /**
   * POST /api/orders/{id}/transfers/{transferId}/cancel 撤回（发起人）/ 撤销（主管）待确认的转交（v1.3）
   * @returns {Promise<OrderDetail>}
   */
  cancelTransfer(id, transferId, opts) {
    return post('/api/orders/' + id + '/transfers/' + transferId + '/cancel', {}, opts);
  }
};
/** orders.void 的别名（避免部分编辑器对保留字属性报警） */
orders.voidOrder = orders.void;

/* ---------------- 5. 打卡 ---------------- */
const punches = {
  /**
   * GET /api/punches/context 打卡上下文
   * @param {number} [orderId] 省略时服务端自动选择工单
   * @returns {Promise<null|{orderId:number,orderNo:string,customerName:string,address:string,latitude:number,longitude:number,
   *   nextKind:'Arrive'|'Leave',openArriveTime:?string,blockedReason:?string,rangeMeters:number,serverTime:string,engineerName:string,
   *   myRole:'Lead'|'Assistant'}>}
   *   无可打卡工单时为 null
   */
  context(orderId, opts) {
    return get('/api/punches/context', orderId ? { orderId: orderId } : null, opts);
  },
  /**
   * POST /api/punches 打卡
   * @param {{orderId:number,kind:'Arrive'|'Leave',latitude:number,longitude:number,address:string,photoFileId:number,formVersion?:number,workContent?:string}} body
   *   v2.1：formVersion=2 时，离场打卡当天还没写工作内容且 workContent 为空 → 40000「请先填写今天的工作内容」；context 返回 todayWorkContent
   * @returns {Promise<{punch:PunchDto,order:OrderListItem}>} 类型已变化 → 40900「打卡状态已变化，请刷新」
   */
  create(body, opts) {
    return post('/api/punches', body, opts);
  }
};

/* ---------------- 6. 工时 ---------------- */
const hours = {
  /**
   * GET /api/hours/today
   * @param {number} [engineerId] 仅 Supervisor 查看他人时传
   * @returns {Promise<{date:string,closedMinutes:number,running:boolean,runningSince:?string,serverTime:string,
   *   firstArriveTime:?string,tripDay:number,entries:Array<{orderId,orderNo,customerName,arrive:PunchDto,leave:?PunchDto,minutes:number,isSupplement:boolean,role:'Lead'|'Assistant'|'Former'}>}>}
   */
  today(engineerId, opts) {
    return get('/api/hours/today', engineerId ? { engineerId: engineerId } : null, opts);
  },
  /**
   * GET /api/hours/month
   * @param {number} year
   * @param {number} month 1-12
   * @param {number} [engineerId]
   * @returns {Promise<{year:number,month:number,totalMinutes:number,tripDays:number,
   *   days:Array<{date:string,minutes:number,running:boolean,hasSupplement:boolean,
   *   entries:Array<{orderId,orderNo,customerName,arriveTime,leaveTime,minutes,isSupplement,supplementReason,missing,role}>}>}>}
   */
  month(year, month, engineerId, opts) {
    const q = { year: year, month: month };
    if (engineerId) q.engineerId = engineerId;
    return get('/api/hours/month', q, opts);
  }
};

/* ---------------- 7. 首页聚合 ---------------- */
const home = {
  /**
   * GET /api/home/engineer
   * @returns {Promise<{user:User,today:Object,state:'working'|'next'|'idle',current:?OrderListItem,
   *   next:?(OrderListItem & {address,contactName,contactPhone,latitude,longitude}),upcoming:OrderListItem[],
   *   hall:{count:number,urgentCount:number,items:OrderListItem[]},recentDone:OrderListItem[],onHold:OrderListItem[],monthMinutes:number,
   *   transfersToMe:OrderListItem[]}>}
   *   today 结构同 hours.today()；v1.3 transfersToMe = 待我确认的转交（每项带 pendingTransfer）
   */
  engineer(opts) {
    return get('/api/home/engineer', null, opts);
  },
  /**
   * GET /api/home/supervisor
   * @returns {Promise<{user:User,now:string,onSiteCount:number,
   *   timeline:Array<{engineer:UserBrief,segments:Array<{start:string,end:?string,customerName:string,orderId:number}>,note:string}>,
   *   todos:Array<{type:'HoldRequest'|'AssistantRequest'|'Unassigned'|'Submitted'|'PriceSuggestion'|'MissingPunch'|'DistanceAbnormal',
   *   orderId:number,requestId:?number,title:string,subtitle:string,urgent?:boolean}>}>}
   */
  supervisor(opts) {
    return get('/api/home/supervisor', null, opts);
  },
  /** GET /api/home/boss 总经理总览（v2.18） */
  boss(opts) {
    return get('/api/home/boss', null, opts);
  }
};

/* ---------------- 指派面板 ---------------- */
const engineers = {
  /**
   * GET /api/engineers（Supervisor + Engineer：负责人申请协助人时选人）
   * @returns {Promise<Array<{user:UserBrief,doingCount:number,acceptedCount:number,submittedCount:number,assistCount:number,onSiteNow:boolean,loadText:string}>>}
   */
  list(opts) {
    return get('/api/engineers', null, opts);
  },
  /**
   * v2.28 GET /api/engineers?allBranches=true 连别的分公司的工程师一起列（跨分公司指派 / 请协助 / 转交时用）。
   * 本分公司的排前面；每人多一个 otherBranch，user 里有 branchId / branchName。
   */
  listAll(opts) {
    return get('/api/engineers', { allBranches: true }, opts);
  }
};

/** GET /api/sales（v2.2）在职销售名单：工程师发起收费确认时选人 @returns {Promise<UserBrief[]>} */
const sales = {
  list(opts) {
    return get('/api/sales', null, opts);
  },
  /** v2.28 GET /api/sales?orderId= 这张工单所在分公司的销售（分享给销售、交给销售报价只能找他们） */
  forOrder(orderId, opts) {
    return get('/api/sales', { orderId: orderId }, opts);
  }
};

/**
 * v2.27 销售主管的「人员管理」：销售团队每个人名下有多少、转接（只能转单，不能停用账号）
 * SalesOwn = {sales:UserBrief, positionName, enabled, openOrders, closedOrders, customers, charges}
 */
const salesTeam = {
  /** GET /api/sales-team @returns {Promise<SalesOwn[]>} */
  list(opts) {
    return get('/api/sales-team', null, opts);
  },
  /** GET /api/sales-team/{id}/handover → {from:SalesOwn, candidates:SalesOwn[]} */
  handoverInfo(id, opts) {
    return get('/api/sales-team/' + id + '/handover', null, opts);
  },
  /** POST /api/sales-team/{id}/handover body:{toId,openOrders,closedOrders,customers,charges}（disable 不能传 true） */
  handover(id, body, opts) {
    return post('/api/sales-team/' + id + '/handover', body, opts);
  }
};

/* ---------------- 8. 主管后台 ---------------- */
const admin = {
  /**
   * GET /api/admin/overview
   * @returns {Promise<{pending,urgentPending,inProgress,onSiteEngineers,submitted,closedThisWeek,weekMinutes,updatedAt,
   *   onHold,pendingRequests,unpriced,priceSuggestions}>}
   */
  overview(opts) {
    return get('/api/admin/overview', null, opts);
  },
  /**
   * POST /api/admin/punches/supplement 补录缺卡
   * @param {{orderId:number,arrivePunchId:number,kind:'Leave'|'Arrive',time:string,reason:string}} body
   * @returns {Promise<OrderDetail>}
   */
  supplement(body, opts) {
    return post('/api/admin/punches/supplement', body, opts);
  },
  /**
   * GET /api/admin/export/orders → xlsx，下载到本地
   * @param {{from?:string,to?:string,status?:string}} [params]
   * @returns {Promise<string>} tempFilePath（可用 wx.openDocument({filePath, fileType:'xlsx'}) 打开）
   */
  exportOrders(params) {
    return http.download('/api/admin/export/orders', params);
  },
  /**
   * GET /api/admin/export/hours → xlsx
   * @param {number} year
   * @param {number} month
   * @returns {Promise<string>} tempFilePath
   */
  exportHours(year, month) {
    return http.download('/api/admin/export/hours', { year: year, month: month });
  },
  /**
   * GET /api/admin/employees
   * @returns {Promise<Array<{id,name,phone,role,roleName,department,enabled,bound,avatarUrl}>>}
   */
  employees(opts) {
    return get('/api/admin/employees', null, opts);
  },
  /**
   * POST /api/admin/employees
   * @param {{name:string,phone:string,role:string,department:string}} body
   */
  createEmployee(body, opts) {
    return post('/api/admin/employees', body, opts);
  },
  /**
   * PUT /api/admin/employees/{id}
   * @param {number} id
   * @param {{name:string,phone:string,role:string,department:string,enabled:boolean}} body
   */
  updateEmployee(id, body, opts) {
    return put('/api/admin/employees/' + id, body, opts);
  },
  /**
   * POST /api/admin/employees/{id}/unbind 解绑微信
   * @param {number} id
   */
  unbindEmployee(id, opts) {
    return post('/api/admin/employees/' + id + '/unbind', {}, opts);
  }
};

/* ---------------- 注册审批（v1.8，小程序端） ---------------- */
/** v2.25 总经理助理：人员名单和权限、所有人的工时、导出 Excel（后台 v2.20） */
const assistant = {
  /** GET /api/assistant/staff/{id}/handover（v2.26）这位销售名下有多少、能交给谁：{from:SalesOwn, candidates:SalesOwn[]}，SalesOwn={sales,openOrders,closedOrders,customers,charges} */
  handoverInfo(id, opts) {
    return get('/api/assistant/staff/' + id + '/handover', null, opts);
  },
  /** POST /api/assistant/staff/{id}/handover body:{toId,openOrders,closedOrders,customers,charges,disable} → {fromName,toName,orders,customers,charges,disabled,time} */
  handover(id, body, opts) {
    return post('/api/assistant/staff/' + id + '/handover', body, opts);
  },
  /**
   * GET /api/assistant/staff
   * @returns {Promise<{items:{id:number,name:string,phone:string,position:string,positionName:string,department:string,enabled:boolean,
   *   canApprove:boolean,isAdmin:boolean,avatarUrl:?string,createdAt:string,editable:boolean}[],departments:string[],
   *   positions:{key:string,name:string}[]}>} phone 中间四位是星号；editable=false 的只能看
   */
  staff(opts) {
    return get('/api/assistant/staff', null, opts);
  },
  /**
   * PUT /api/assistant/staff/{id} 只传要改的：{position?,department?,canApprove?,enabled?}
   * 改自己 / 管理员 / 总经理 / 助理 → 40300；分管理员、总经理、助理岗位 → 40000
   */
  updateStaff(id, body, opts) {
    return put('/api/assistant/staff/' + id, body, opts);
  },
  /** GET /api/assistant/hours?year=&month= 每个工程师一行（和电脑后台「工时」同一份） */
  hours(year, month, opts) {
    return get('/api/assistant/hours', { year: year, month: month }, opts);
  },
  /** GET /api/assistant/hours/month?engineerId=&year=&month= 一个人这个月每天的明细 */
  hoursMonth(engineerId, year, month, opts) {
    return get('/api/assistant/hours/month', { engineerId: engineerId, year: year, month: month }, opts);
  },
  /** GET /api/assistant/export/hours → xlsx 本地路径。engineerIds 不传 = 全部 */
  exportHours(year, month, engineerIds, opts) {
    const q = { year: year, month: month };
    if (engineerIds && engineerIds.length) q.engineerIds = engineerIds.join(',');
    return http.download('/api/assistant/export/hours', q, opts);
  },
  /** GET /api/assistant/export/orders?from=&to= → xlsx 本地路径（按建单日期） */
  exportOrders(from, to, opts) {
    return http.download('/api/assistant/export/orders', { from: from, to: to }, opts);
  }
};

const registrations = {
  /**
   * GET /api/registrations 管理员或有「注册审批权限」的人可用（user.canApprove）
   * @returns {Promise<{pendingCount:number,items:{id:number,name:string,phone:string,status:'Pending'|'Approved'|'Rejected',
   *   statusText:string,rejectReason:?string,submittedAt:string,reviewedAt:?string,reviewedByName:?string}[]}>}
   */
  list(opts) {
    return get('/api/registrations', null, opts);
  },
  /**
   * POST /api/registrations/{id}/approve
   * @param {{name?:string,position:'Engineer'|'Sales'|'SalesManager'|'Supervisor',department:string}} body
   *   这里不能传管理员岗位 / isAdmin（40000「管理员权限请到电脑后台设置」）
   */
  approve(id, body, opts) {
    return post('/api/registrations/' + id + '/approve', body, opts);
  },
  /** POST /api/registrations/{id}/reject */
  reject(id, reason, opts) {
    return post('/api/registrations/' + id + '/reject', { reason: reason }, opts);
  }
};

/* ---------- v2.14 销售的客户 / 主管统计 ---------- */

const customers = {
  /** GET /api/customers 我的客户（第一次打开时把以前工单里的客户整理进来） */
  list(keyword, opts, ownerId) {
    const q = {};
    if (keyword) q.keyword = keyword;
    if (ownerId) q.ownerId = ownerId; // v2.18 总经理按销售筛
    return get('/api/customers', q, opts);
  },
  /** GET /api/customers/{id} 客户资料 + 设备 + 报修记录 */
  detail(id, opts) {
    return get('/api/customers/' + id, null, opts);
  },
  /** POST /api/customers */
  create(body, opts) {
    return post('/api/customers', body, opts);
  },
  /** PUT /api/customers/{id} */
  update(id, body, opts) {
    return put('/api/customers/' + id, body, opts);
  }
};

const stats = {
  /** GET /api/stats/month 主管统计：概览 / 人员 / 客户 / 收费 */
  month(year, month, opts) {
    return get('/api/stats/month', { year: year, month: month }, opts);
  }
};

module.exports = {
  customers,
  stats,
  registrations,
  assistant,
  salesTeam,
  auth,
  me,
  files,
  orders,
  punches,
  hours,
  home,
  engineers,
  sales,
  admin
};
