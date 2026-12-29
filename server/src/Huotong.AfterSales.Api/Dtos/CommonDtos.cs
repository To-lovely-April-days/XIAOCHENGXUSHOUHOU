using Huotong.AfterSales.Api.Domain;

namespace Huotong.AfterSales.Api.Dtos;

public class UserBrief
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public string Surname { get; set; } = "";
    public string? AvatarUrl { get; set; }
    public Role Role { get; set; }
    /// <summary>v2.27 所属分公司；null = 总部</summary>
    public int? BranchId { get; set; }
    /// <summary>v2.27 分公司名（总部的人是「总部」；还没有任何分公司时为空）</summary>
    public string BranchName { get; set; } = "";
}

public class UserDto : UserBrief
{
    public string RoleName { get; set; } = "";
    /// <summary>v1.7 岗位；role 仍是权限角色（Engineer / Sales / Supervisor）</summary>
    public Position Position { get; set; }
    public bool IsAdmin { get; set; }
    /// <summary>v1.8 能否在小程序里审批注册（管理员或有注册审批权限）</summary>
    public bool CanApprove { get; set; }
    public string Department { get; set; } = "";
    public string PhoneMasked { get; set; } = "";
    public string? Phone { get; set; }
}

public class FileDto
{
    public int Id { get; set; }
    public string Url { get; set; } = "";
    public FileCategory Category { get; set; }
    public string MimeType { get; set; } = "";
    public DateTime CreatedAt { get; set; }
    /// <summary>展示名与下载名（v1.2）</summary>
    public string Name { get; set; } = "";
    public long Size { get; set; }
    public FileKind Kind { get; set; }
    /// <summary>存储扩展名，小写不带点</summary>
    public string Ext { get; set; } = "";
    /// <summary>v2.0 完工照片的阶段：Before | After | null</summary>
    public string? Stage { get; set; }
}

/// <summary>工单附件（v1.2）：建单照片 + 新附件</summary>
public class AttachmentDto : FileDto
{
    public string Source { get; set; } = "";
    public string SourceLabel { get; set; } = "";
    public bool Restricted { get; set; }
    public UserBrief? Uploader { get; set; }
    public bool CanDelete { get; set; }
    public bool CanToggleRestricted { get; set; }
    // ---------- v1.3：附件类别（非附件来源的行：null / "" / "" / false） ----------
    public AttachmentType? AttachmentType { get; set; }
    /// <summary>完整标题</summary>
    public string AttachmentTypeLabel { get; set; } = "";
    /// <summary>短标题</summary>
    public string AttachmentTypeShort { get; set; } = "";
    public bool CanChangeType { get; set; }
}

/// <summary>工单的一台设备（v1.3）</summary>
public class DeviceDto
{
    public int Seq { get; set; }
    public string Name { get; set; } = "";
    public string Sn { get; set; } = "";
    public string Model { get; set; } = "";
    /// <summary>DeviceRules.Title</summary>
    public string Title { get; set; } = "";
}

/// <summary>转交记录（v1.3）。没有 can* 字段：能不能接手 / 拒绝 / 撤回只看 OrderDetail.actions</summary>
public class TransferDto
{
    public int Id { get; set; }
    public int OrderId { get; set; }
    public TransferStatus Status { get; set; }
    public string StatusText { get; set; } = "";
    public UserBrief From { get; set; } = new();
    public UserBrief To { get; set; } = new();
    public string Reason { get; set; } = "";
    public DateTime CreatedAt { get; set; }
    public DateTime? DecidedAt { get; set; }
    /// <summary>结束它的人；系统失效时为 null</summary>
    public UserBrief? DecidedBy { get; set; }
    /// <summary>拒绝理由 / 失效原因</summary>
    public string? Reply { get; set; }
    /// <summary>可直接展示的一句话</summary>
    public string Text { get; set; } = "";
}

/// <summary>文件中心的统一行（v1.2）</summary>
public class FileCenterItem : AttachmentDto
{
    public int OrderId { get; set; }
    public string OrderNo { get; set; } = "";
    public string CustomerName { get; set; } = "";
    public OrderStatus OrderStatus { get; set; }
}

/// <summary>v1.9 文件中心的一个「工单文件夹」</summary>
public class FileFolderDto
{
    public int OrderId { get; set; }
    public string OrderNo { get; set; } = "";
    public string CustomerName { get; set; } = "";
    public string? ProjectNo { get; set; }
    public string? DeviceText { get; set; }
    public OrderStatus Status { get; set; }
    public ServiceType ServiceType { get; set; }
    public int FileCount { get; set; }
    public long TotalSize { get; set; }
    public DateTime LastUploadAt { get; set; }
    /// <summary>三类签字单据各有几份（0 = 还没传）</summary>
    public int SatCount { get; set; }
    public int OnsiteRepairCount { get; set; }
    public int FactoryRepairCount { get; set; }
}

public class FileFolderPage
{
    public List<FileFolderDto> Items { get; set; } = new();
    /// <summary>文件夹（工单）数</summary>
    public int Total { get; set; }
    public int TotalFiles { get; set; }
    public long TotalSize { get; set; }
    public int Page { get; set; }
    public int PageSize { get; set; }
}

public class FileCenterPage
{
    public List<FileCenterItem> Items { get; set; } = new();
    public int Total { get; set; }
    public long TotalSize { get; set; }
    public int Page { get; set; }
    public int PageSize { get; set; }
    public Dictionary<string, int> Counts { get; set; } = new();
}

public class OrderListItem
{
    /// <summary>v2.27 这张单归哪个分公司</summary>
    public int? BranchId { get; set; }
    public string BranchName { get; set; } = "";
    /// <summary>v2.27 这张单不是当前登录人所在分公司的（本分公司的人被派过去了才看得到）。售后主管 / 销售对这种单只能看不能操作</summary>
    public bool OtherBranch { get; set; }
    public int Id { get; set; }
    public string OrderNo { get; set; } = "";
    public OrderStatus Status { get; set; }
    public Urgency Urgency { get; set; }
    public ServiceType ServiceType { get; set; }
    /// <summary>v2.4 工单种类：Repair 维修 / Install 安装调试</summary>
    public OrderKind Kind { get; set; }
    public string KindText { get; set; } = "";
    public ProblemType ProblemType { get; set; }
    public string CustomerName { get; set; } = "";
    public string City { get; set; } = "";
    public string Region { get; set; } = "";
    /// <summary>v1.3：旧单为 null（界面展示「—」）</summary>
    public string? ProjectNo { get; set; }
    /// <summary>v1.3：设备汇总文字，永不为空（没有设备 = 「未填设备」）</summary>
    public string DeviceText { get; set; } = "";
    /// <summary>保留（旧客户端用）：第一台设备的 title</summary>
    public string DeviceModel { get; set; } = "";
    /// <summary>保留（旧客户端用）：第一台设备的编号</summary>
    public string DeviceSn { get; set; } = "";
    public string Symptom { get; set; } = "";
    /// <summary>Engineer 永远为 null；未定价为 null</summary>
    public decimal? Price { get; set; }
    /// <summary>Engineer 永远为 null</summary>
    public bool? PriceSet { get; set; }
    public UserBrief? Assignee { get; set; }
    public List<UserBrief> Assistants { get; set; } = new();
    /// <summary>Lead / Assistant；v1.3 新增 Former = 当前用户是本单「已退出」的人（有退出记录）</summary>
    public ParticipantRole? MyRole { get; set; }
    /// <summary>已转交 / 已改派；仅 MyRole = Former 时非 null</summary>
    public string? MyExitText { get; set; }
    /// <summary>本单待确认的转交（v1.3）；任何能看到这张单的人都能看到</summary>
    public TransferDto? PendingTransfer { get; set; }
    public int? MyMinutes { get; set; }
    public DateTime? MyOnSiteSince { get; set; }
    public int ProgressStep { get; set; }
    public HoldReasonType? HoldReasonType { get; set; }
    public string? HoldText { get; set; }
    public OrderStatus? HoldFromStatus { get; set; }
    public int PendingRequestCount { get; set; }
    public string? FactoryText { get; set; }
    public UserBrief Creator { get; set; } = new();
    /// <summary>v2.23 这张单归哪位销售（没有 = null）</summary>
    public UserBrief? Sales { get; set; }
    /// <summary>售后分享的：谁分享的、什么时候（销售自己建的单为 null）</summary>
    public string? SalesSharedByName { get; set; }
    public DateTime? SalesSharedAt { get; set; }
    /// <summary>这张单是别人分享给当前用户的（当前用户是这张单的销售，但不是建单人）</summary>
    public bool SharedToMe { get; set; }
    /// <summary>当前用户能不能分享给销售 / 换人（售后建的单，且是建单人、处理人或售后主管）</summary>
    public bool CanShareSales { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? ClaimedAt { get; set; }
    public DateTime? AppointmentTime { get; set; }
    public DateTime? SubmittedAt { get; set; }
    public DateTime? ClosedAt { get; set; }
    public int TotalMinutes { get; set; }
    public DateTime? OnSiteSince { get; set; }
    public DateTime? LastArriveTime { get; set; }
    public List<IssueType> Issues { get; set; } = new();
}

/// <summary>首页 next：OrderListItem + 地址联系人</summary>
public class NextOrderDto : OrderListItem
{
    public string Address { get; set; } = "";
    public string ContactName { get; set; } = "";
    public string ContactPhone { get; set; } = "";
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
}

public class CompletionDto
{
    public string FaultCause { get; set; } = "";
    public string Solution { get; set; } = "";
    public string PartsReplaced { get; set; } = "";
    public RunStatus RunStatus { get; set; }
    public DateTime? SubmittedAt { get; set; }
    /// <summary>v2.0 远程：客户确认方式；返厂：寄回前测试结果。没有时为 null</summary>
    public string? CustomerConfirm { get; set; }
    public string? TestResult { get; set; }
    /// <summary>v2.4 安装调试：遗留问题；这类工单的「安装调试情况」放在 solution 里，faultCause 为空</summary>
    public string? OpenIssues { get; set; }
}

public class OrderFilesDto
{
    public List<FileDto> OrderPhotos { get; set; } = new();
    public List<FileDto> PunchPhotos { get; set; } = new();
    public List<FileDto> ProcessPhotos { get; set; } = new();
    public List<FileDto> Signatures { get; set; } = new();
    public List<FileDto> FactoryPhotos { get; set; } = new();
}

public class IssueDetailDto
{
    public IssueType Type { get; set; }
    public string Text { get; set; } = "";
    public int? PunchId { get; set; }
    public DateOnly Date { get; set; }
    public UserBrief? Engineer { get; set; }
    /// <summary>v2.32 缺卡：当前登录人能不能给这一条申请补卡（本人的缺卡、还没有申请在等审批）</summary>
    public bool CanRequestSupplement { get; set; }
    /// <summary>v2.32 缺卡：已经有一条补卡申请在等主管审批</summary>
    public bool HasPendingSupplement { get; set; }
}

public class PriceSuggestionDto
{
    public int Id { get; set; }
    public decimal Amount { get; set; }
    public string? Note { get; set; }
    public UserBrief By { get; set; } = new();
    public DateTime CreatedAt { get; set; }
    /// <summary>主管尚未在此建议之后定价</summary>
    public bool Pending { get; set; }
}

public class HoldDto
{
    public HoldReasonType ReasonType { get; set; }
    public string ReasonText { get; set; } = "";
    public string? Note { get; set; }
    public string Text { get; set; } = "";
    public OrderStatus FromStatus { get; set; }
    public DateTime? At { get; set; }
    public UserBrief? By { get; set; }
}

public class RequestDto
{
    public int Id { get; set; }
    public int OrderId { get; set; }
    public OrderRequestType Type { get; set; }
    public RequestStatus Status { get; set; }
    public UserBrief Requester { get; set; } = new();
    public DateTime CreatedAt { get; set; }
    public HoldReasonType? ReasonType { get; set; }
    public string? ReasonText { get; set; }
    public string? Note { get; set; }
    public string Text { get; set; } = "";
    public UserBrief? Engineer { get; set; }
    /// <summary>v2.0 升级服务方式申请的目标</summary>
    public ServiceType? TargetServiceType { get; set; }
    /// <summary>v2.29 修改设备资料申请：想改成的项目编号、设备清单，以及一条条「原来 → 改成」</summary>
    public string? ProjectNo { get; set; }
    public List<DeviceItemDto>? Devices { get; set; }
    public List<string>? Changes { get; set; }
    /// <summary>v2.32 补卡申请：对应的到场打卡、到场时间、想补成的离场时间</summary>
    public int? PunchId { get; set; }
    public DateTime? ArriveTime { get; set; }
    public DateTime? LeaveTime { get; set; }
    public UserBrief? Decider { get; set; }
    public DateTime? DecidedAt { get; set; }
    public string? Reply { get; set; }
    public bool CanDecide { get; set; }
    public bool CanCancel { get; set; }
}

public class ParticipantDto
{
    public UserBrief User { get; set; } = new();
    public ParticipantRole Role { get; set; }
    public int TotalMinutes { get; set; }
    public DateTime? OnSiteSince { get; set; }
    public bool MissingPunch { get; set; }
    /// <summary>v1.3：已转交 / 已改派；只有带退出记录的 Former 有值</summary>
    public string? ExitText { get; set; }
    public DateTime? ExitedAt { get; set; }
}

public class FactoryNodeDto
{
    public FactoryNode Node { get; set; }
    public string Label { get; set; } = "";
    /// <summary>done / current / todo / skipped</summary>
    public string State { get; set; } = "todo";
    public bool Recorded { get; set; }
    public DateTime? Time { get; set; }
    public UserBrief? Operator { get; set; }
    public string? Courier { get; set; }
    public string? TrackingNo { get; set; }
    public string? Note { get; set; }
    public List<FileDto> Photos { get; set; } = new();
    public bool CanRecord { get; set; }
    public bool CanEdit { get; set; }
}

public class FactoryDto
{
    public List<FactoryNodeDto> Nodes { get; set; } = new();
}

/// <summary>v2.1 每日工作内容的一条</summary>
public class WorkLogDto
{
    public int Id { get; set; }
    /// <summary>yyyy-MM-dd</summary>
    public string Date { get; set; } = "";
    public string Content { get; set; } = "";
    public UserBrief Engineer { get; set; } = new();
    public DateTime CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }
    /// <summary>是不是当前用户今天写的（可以改）</summary>
    public bool CanEdit { get; set; }
}

/// <summary>v2.2 收费确认的一步</summary>
public class ChargeStepDto
{
    public string Title { get; set; } = "";
    public bool Done { get; set; }
    public bool Current { get; set; }
    /// <summary>经办人；还没人办时是「等待 XX 处理」里的 XX</summary>
    public string? Who { get; set; }
    public DateTime? Time { get; set; }
    /// <summary>办完后的一句话（不含金额）</summary>
    public string? Note { get; set; }
}

/// <summary>v2.2 收费确认。金额、报价说明、销售总监意见对工程师一律不返回</summary>
public class ChargeDto
{
    /// <summary>None（还没判断）/ Quoting / DirectorReview / SupervisorConfirm / Confirmed / Free</summary>
    public string Status { get; set; } = "None";
    public string StatusText { get; set; } = "";
    /// <summary>进行中：工程师暂时不能开始处理 / 到场打卡 / 提交完工</summary>
    public bool Pending { get; set; }
    public string? Reason { get; set; }
    public decimal? Amount { get; set; }
    public string? QuoteNote { get; set; }
    public bool? Paid { get; set; }
    public string? PaidText { get; set; }
    public string? DirectorNote { get; set; }
    public string? SupervisorNote { get; set; }
    public string? ReturnNote { get; set; }
    public UserBrief? Requester { get; set; }
    public UserBrief? Sales { get; set; }
    public UserBrief? Director { get; set; }
    public List<ChargeStepDto> Steps { get; set; } = new();
    /// <summary>销售提的单：报价固定交给提单的销售；否则工程师自己选</summary>
    public UserBrief? FixedSales { get; set; }
    public bool CanDecide { get; set; }
    public bool CanQuote { get; set; }
    public bool CanReview { get; set; }
    public bool CanConfirm { get; set; }
}

public class OrderDetail : OrderListItem
{
    /// <summary>v2.2 收费确认（永不为 null；还没判断时 status = None）</summary>
    public ChargeDto Charge { get; set; } = new();
    /// <summary>v2.1 每日工作内容：日期新的在前，同一天按填写时间</summary>
    public List<WorkLogDto> WorkLogs { get; set; } = new();
    /// <summary>v2.1 当前用户现在能不能写今日工作（本单的负责人 / 协助人，工单在待启动、处理中、暂停搁置）</summary>
    public bool CanWriteWorkLog { get; set; }
    /// <summary>v2.1 当前用户今天已经写的内容；没写为 null</summary>
    public string? MyTodayWorkLog { get; set; }
    public OrderSource Source { get; set; }
    public string ContactName { get; set; } = "";
    public string ContactPhone { get; set; } = "";
    public string Address { get; set; } = "";
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    /// <summary>v1.3：SAT 完成时间（satSigned = true）/ 发货时间（false）；""、yyyy-MM-dd 或旧数据的 yyyy-MM</summary>
    public string SatDate { get; set; } = "";
    /// <summary>v1.3 含义：是否已完成 SAT</summary>
    public bool SatSigned { get; set; }
    public string SatText { get; set; } = "";
    public string SatDateLabel { get; set; } = "";
    public string ProductStage { get; set; } = "";
    /// <summary>当前用户现在可以修改 SAT 信息</summary>
    public bool CanEditSat { get; set; }
    /// <summary>v2.29 当前登录人改设备资料的方式："direct" 直接改；"request" 要提交申请等主管同意；null 不能改</summary>
    public string? DeviceEdit { get; set; }
    /// <summary>v2.29 有一条修改设备资料的申请正在等审批（这时不能再提新的）</summary>
    public bool HasPendingDeviceEdit { get; set; }
    /// <summary>v2.30 当前登录人删除这张单的方式："direct" 直接删；"request" 要申请；null 不能删</summary>
    public string? DeleteMode { get; set; }
    /// <summary>v2.30 删除时必须写原因（工单已经走下去了）</summary>
    public bool DeleteNeedsReason { get; set; }
    /// <summary>v2.30 这张单的删除归销售主管批（false = 归售后主管）</summary>
    public bool DeleteBySales { get; set; }
    /// <summary>v2.30 有一条删除申请正在等审批</summary>
    public bool HasPendingDelete { get; set; }
    /// <summary>v2.30 这次操作把工单删掉了：客户端应离开详情页</summary>
    public bool Deleted { get; set; }
    /// <summary>设备清单，按 seq 正序</summary>
    public List<DeviceDto> Devices { get; set; } = new();
    /// <summary>本单全部转交记录（含已结束的），按 createdAt、id 正序</summary>
    public List<TransferDto> Transfers { get; set; } = new();
    /// <summary>仅当前用户是「已退出」的工程师时非 null</summary>
    public string? ReadOnlyText { get; set; }
    public string FaultTime { get; set; } = "";
    public string CustomerTried { get; set; } = "";
    public string SiteEnvironment { get; set; } = "";
    public string? CustomerRequest { get; set; }
    public DateTime? PriceSetAt { get; set; }
    public PriceSuggestionDto? PriceSuggestion { get; set; }
    /// <summary>保留（旧客户端用）：= holdText</summary>
    public string? HoldReason { get; set; }
    public HoldDto? Hold { get; set; }
    public List<RequestDto> Requests { get; set; } = new();
    public List<ParticipantDto> Participants { get; set; } = new();
    public FactoryDto? Factory { get; set; }
    public string? CloseBlockedReason { get; set; }
    public List<string> CloseHints { get; set; } = new();
    public CompletionDto? Completion { get; set; }
    public OrderFilesDto Files { get; set; } = new();
    public List<PunchDto> Punches { get; set; } = new();
    public List<StatusLogDto> Logs { get; set; } = new();
    public List<IssueDetailDto> IssueDetails { get; set; } = new();
    public List<string> Actions { get; set; } = new();
    // ---------- v1.2：附件 ----------
    /// <summary>当前用户可见的附件，按 createdAt、id 正序</summary>
    public List<AttachmentDto> Attachments { get; set; } = new();
    public bool CanAddAttachment { get; set; }
    public bool CanRestrictAttachment { get; set; }
    public int AttachmentLimit { get; set; } = 50;
    /// <summary>还能再加几个（含当前用户看不到的受限附件）</summary>
    public int AttachmentRemaining { get; set; }
}

public class PunchDto
{
    public int Id { get; set; }
    public int OrderId { get; set; }
    public UserBrief Engineer { get; set; } = new();
    public PunchKind Kind { get; set; }
    public DateTime Time { get; set; }
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    public string Address { get; set; } = "";
    public int? DistanceMeters { get; set; }
    public bool OutOfRange { get; set; }
    public FileDto? Photo { get; set; }
    public bool IsSupplement { get; set; }
    public UserBrief? SupplementBy { get; set; }
    public string? SupplementReason { get; set; }
    public DateTime? SupplementAt { get; set; }
    public int? PairMinutes { get; set; }
}

public class StatusLogDto
{
    public int Id { get; set; }
    public string Text { get; set; } = "";
    public DateTime Time { get; set; }
    public UserBrief Actor { get; set; } = new();
    public OrderStatus ToStatus { get; set; }
    public LogKind Kind { get; set; }
}

public class ListResult<T>
{
    public List<T> Items { get; set; } = new();
    public Dictionary<string, int> Counts { get; set; } = new();
}

public class PagedOrders
{
    public List<OrderListItem> Items { get; set; } = new();
    public int Total { get; set; }
    public int Page { get; set; }
    public int PageSize { get; set; }
    public Dictionary<string, int> Counts { get; set; } = new();
}
