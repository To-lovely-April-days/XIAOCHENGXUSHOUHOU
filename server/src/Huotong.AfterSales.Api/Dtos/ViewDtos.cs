using Huotong.AfterSales.Api.Domain;

namespace Huotong.AfterSales.Api.Dtos;

public class MeDto
{
    public UserDto User { get; set; } = new();
    public int MonthMinutes { get; set; }
    public int ActiveOrderCount { get; set; }
    public int MonthTripDays { get; set; }
    /// <summary>v1.8 待审批的注册申请数；当前用户不能审批时为 null</summary>
    public int? PendingRegistrations { get; set; }
    /// <summary>v2.2 等我处理的收费确认数（销售报价 / 销售总监审核 / 售后主管确认）</summary>
    public int ChargeTodoCount { get; set; }
}

public class RecentCustomerDto
{
    public string CustomerName { get; set; } = "";
    public string ContactName { get; set; } = "";
    public string ContactPhone { get; set; } = "";
    public string Address { get; set; } = "";
    public double Latitude { get; set; }
    public double Longitude { get; set; }
    public string DeviceModel { get; set; } = "";
    public string DeviceSn { get; set; } = "";
    public string SatDate { get; set; } = "";
    public bool SatSigned { get; set; }
    public string? ProjectNo { get; set; }
    /// <summary>v1.3：该客户最近一张工单的设备清单</summary>
    public List<DeviceItemDto> Devices { get; set; } = new();
}

public class DeviceItemDto
{
    public string Name { get; set; } = "";
    public string Sn { get; set; } = "";
    public string Model { get; set; } = "";
}

public class PunchContextDto
{
    public int OrderId { get; set; }
    public string OrderNo { get; set; } = "";
    public string CustomerName { get; set; } = "";
    public string Address { get; set; } = "";
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    public PunchKind NextKind { get; set; }
    public DateTime? OpenArriveTime { get; set; }
    public string? BlockedReason { get; set; }
    public int RangeMeters { get; set; }
    public DateTime ServerTime { get; set; }
    public string EngineerName { get; set; } = "";
    public ParticipantRole? MyRole { get; set; }
    /// <summary>v2.1 本人今天在这张单上已经写的工作内容（离场打卡页带出来）；没写为 null</summary>
    public string? TodayWorkContent { get; set; }
}

public class PunchResultDto
{
    public PunchDto Punch { get; set; } = new();
    public OrderListItem Order { get; set; } = new();
}

public class TodayEntryDto
{
    public int OrderId { get; set; }
    public string OrderNo { get; set; } = "";
    public string CustomerName { get; set; } = "";
    public PunchDto Arrive { get; set; } = new();
    public PunchDto? Leave { get; set; }
    public int Minutes { get; set; }
    public bool IsSupplement { get; set; }
    /// <summary>此工程师当前在该工单的角色</summary>
    public ParticipantRole Role { get; set; }
}

public class TodayHoursDto
{
    public DateOnly Date { get; set; }
    public int ClosedMinutes { get; set; }
    public bool Running { get; set; }
    public DateTime? RunningSince { get; set; }
    public DateTime ServerTime { get; set; }
    public DateTime? FirstArriveTime { get; set; }
    public int TripDay { get; set; }
    public List<TodayEntryDto> Entries { get; set; } = new();
}

public class MonthEntryDto
{
    public int OrderId { get; set; }
    public string OrderNo { get; set; } = "";
    public string CustomerName { get; set; } = "";
    public DateTime ArriveTime { get; set; }
    public DateTime? LeaveTime { get; set; }
    public int Minutes { get; set; }
    public bool IsSupplement { get; set; }
    public string? SupplementReason { get; set; }
    public bool Missing { get; set; }
    /// <summary>此工程师当前在该工单的角色</summary>
    public ParticipantRole Role { get; set; }
}

public class MonthDayDto
{
    public DateOnly Date { get; set; }
    public int Minutes { get; set; }
    public bool Running { get; set; }
    public bool HasSupplement { get; set; }
    public List<MonthEntryDto> Entries { get; set; } = new();
}

public class MonthHoursDto
{
    public int Year { get; set; }
    public int Month { get; set; }
    public int TotalMinutes { get; set; }
    public int TripDays { get; set; }
    public List<MonthDayDto> Days { get; set; } = new();
}

public class HallSummaryDto
{
    public int Count { get; set; }
    public int UrgentCount { get; set; }
    public List<OrderListItem> Items { get; set; } = new();
}

public class EngineerHomeDto
{
    public UserDto User { get; set; } = new();
    public TodayHoursDto Today { get; set; } = new();
    public string State { get; set; } = "idle";
    public OrderListItem? Current { get; set; }
    public NextOrderDto? Next { get; set; }
    public List<OrderListItem> Upcoming { get; set; } = new();
    public HallSummaryDto Hall { get; set; } = new();
    public List<OrderListItem> RecentDone { get; set; } = new();
    /// <summary>本人参与的暂停搁置工单，按 HoldAt 倒序</summary>
    public List<OrderListItem> OnHold { get; set; } = new();
    /// <summary>v1.3：待我确认的转交（每项带 pendingTransfer），按转交发起时间正序</summary>
    public List<OrderListItem> TransfersToMe { get; set; } = new();
    public int MonthMinutes { get; set; }
}

public class TimelineSegmentDto
{
    public DateTime Start { get; set; }
    public DateTime? End { get; set; }
    public string CustomerName { get; set; } = "";
    public int OrderId { get; set; }
}

public class TimelineRowDto
{
    public UserBrief Engineer { get; set; } = new();
    public List<TimelineSegmentDto> Segments { get; set; } = new();
    public string Note { get; set; } = "";
}

public class TodoDto
{
    public string Type { get; set; } = "";
    public int OrderId { get; set; }
    public int? RequestId { get; set; }
    public string Title { get; set; } = "";
    public bool Urgent { get; set; }
    public string Subtitle { get; set; } = "";
}

public class SupervisorHomeDto
{
    public UserDto User { get; set; } = new();
    public DateTime Now { get; set; }
    public int OnSiteCount { get; set; }
    public List<TimelineRowDto> Timeline { get; set; } = new();
    public List<TodoDto> Todos { get; set; } = new();
    /// <summary>v1.5 待审批的注册申请数</summary>
    public int PendingRegistrations { get; set; }
}

public class EngineerLoadDto
{
    public UserBrief User { get; set; } = new();
    /// <summary>v2.27 不是当前登录人所在分公司的工程师（跨分公司指派 / 协助时才会列出来）</summary>
    public bool OtherBranch { get; set; }
    public int DoingCount { get; set; }
    public int AcceptedCount { get; set; }
    public int SubmittedCount { get; set; }
    public int AssistCount { get; set; }
    public bool OnSiteNow { get; set; }
    public string LoadText { get; set; } = "";
}

public class OverviewDto
{
    public int Pending { get; set; }
    public int UrgentPending { get; set; }
    public int InProgress { get; set; }
    public int OnSiteEngineers { get; set; }
    public int Submitted { get; set; }
    public int ClosedThisWeek { get; set; }
    public int WeekMinutes { get; set; }
    public int OnHold { get; set; }
    public int PendingRequests { get; set; }
    public int Unpriced { get; set; }
    public int PriceSuggestions { get; set; }
    /// <summary>v1.5 待审批的注册申请数</summary>
    public int PendingRegistrations { get; set; }
    public DateTime UpdatedAt { get; set; }
}

public class EmployeeDto
{
    /// <summary>v2.27 所属分公司；null = 总部</summary>
    public int? BranchId { get; set; }
    public string BranchName { get; set; } = "";
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public string Phone { get; set; } = "";
    public Role Role { get; set; }
    public string RoleName { get; set; } = "";
    public Position Position { get; set; }
    public bool IsAdmin { get; set; }
    /// <summary>v1.8 注册审批权限这个开关本身（不含管理员自带的审批能力）</summary>
    public bool CanApprove { get; set; }
    public string Department { get; set; } = "";
    public bool Enabled { get; set; }
    public bool Bound { get; set; }
    public string? AvatarUrl { get; set; }
    public bool HasPassword { get; set; }
}

/// <summary>v1.5 注册申请</summary>
public class RegistrationDto
{
    /// <summary>v2.27 申请人选的分公司（没选为 null）</summary>
    public int? BranchId { get; set; }
    public string BranchName { get; set; } = "";
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public string Phone { get; set; } = "";
    public RegistrationStatus Status { get; set; }
    public string StatusText { get; set; } = "";
    public string? RejectReason { get; set; }
    public DateTime SubmittedAt { get; set; }
    public DateTime? ReviewedAt { get; set; }
    public string? ReviewedByName { get; set; }
    public int? EmployeeId { get; set; }
}

public class RegistrationListDto
{
    public int PendingCount { get; set; }
    public List<RegistrationDto> Items { get; set; } = new();
}

/// <summary>v1.5 提交注册后的结果</summary>
public class RegisterResult
{
    public RegistrationStatus Status { get; set; }
    public string Message { get; set; } = "";
}

// ---------- PC 主管后台（API.md §9） ----------

public class AdminPunchItemDto : PunchDto
{
    public string OrderNo { get; set; } = "";
    public string CustomerName { get; set; } = "";
    /// <summary>缺卡：没有配对离场且早于今天的到场卡</summary>
    public bool Missing { get; set; }
}

public class AdminPunchPageDto
{
    public List<AdminPunchItemDto> Items { get; set; } = new();
    public int Total { get; set; }
    public int Page { get; set; }
    public int PageSize { get; set; }
    public Dictionary<string, int> Counts { get; set; } = new();
}

public class AdminHoursDayDto
{
    /// <summary>v2.22 这一天有没有缺离场卡（小程序里全组的小柱子把这天画成红的）</summary>
    public bool Missing { get; set; }
    public DateOnly Date { get; set; }
    public int Minutes { get; set; }
}

public class AdminHoursEngineerDto
{
    public UserBrief Engineer { get; set; } = new();
    public int TotalMinutes { get; set; }
    public int TripDays { get; set; }
    public int OrderCount { get; set; }
    public int SupplementCount { get; set; }
    public int MissingCount { get; set; }
    public bool RunningNow { get; set; }
    public List<AdminHoursDayDto> Days { get; set; } = new();
}

public class AdminHoursDto
{
    public int Year { get; set; }
    public int Month { get; set; }
    public int TotalMinutes { get; set; }
    public List<AdminHoursEngineerDto> Engineers { get; set; } = new();
}

/// <summary>GET /api/me/subscribe（v1.4）：小程序据此决定是否显示「工单提醒」入口、向微信申请哪些模板</summary>
/// <summary>v2.2 等当前用户处理的收费确认</summary>
public class ChargeTodoDto
{
    public int OrderId { get; set; }
    public string OrderNo { get; set; } = "";
    public string CustomerName { get; set; } = "";
    public bool Urgent { get; set; }
    /// <summary>Quote / Review / Confirm</summary>
    public string Step { get; set; } = "";
    public string Text { get; set; } = "";
}

/// <summary>v2.2 提醒设置里的一类提醒</summary>
public class NoticeItemDto
{
    public string Key { get; set; } = "";
    public string Name { get; set; } = "";
    public string Desc { get; set; } = "";
    public bool On { get; set; }
}

public class NoticeSettingsDto
{
    /// <summary>服务器是否配置了微信提醒；没配置时开关不起作用</summary>
    public bool Enabled { get; set; }
    public List<NoticeItemDto> Items { get; set; } = new();
}

/// <summary>v2.6 站内提醒（铃铛）</summary>
public class InboxDto
{
    public int Unread { get; set; }
    public List<InboxItemDto> Items { get; set; } = new();
}

public class InboxItemDto
{
    public int Id { get; set; }
    public int OrderId { get; set; }
    public string Title { get; set; } = "";
    public string Content { get; set; } = "";
    public string OrderNo { get; set; } = "";
    public string Customer { get; set; } = "";
    public DateTime CreatedAt { get; set; }
    public bool Read { get; set; }
}

public class SubscribeConfigDto
{
    public bool Enabled { get; set; }
    public List<string> TemplateIds { get; set; } = new();
}

// ---------- v2.20 总经理助理：人员名单 ----------

public class StaffDto
{
    /// <summary>v2.27 所属分公司；null = 总部</summary>
    public int? BranchId { get; set; }
    public string BranchName { get; set; } = "";
    public int Id { get; set; }
    public string Name { get; set; } = "";
    /// <summary>中间四位打了星号</summary>
    public string Phone { get; set; } = "";
    public Position Position { get; set; }
    public string PositionName { get; set; } = "";
    public string Department { get; set; } = "";
    public bool Enabled { get; set; }
    /// <summary>能不能审批注册（管理员自带）</summary>
    public bool CanApprove { get; set; }
    public bool IsAdmin { get; set; }
    public string? AvatarUrl { get; set; }
    public DateTime CreatedAt { get; set; }
    /// <summary>助理能不能改这个账号（自己、管理员、总经理、别的助理都不能改）</summary>
    public bool Editable { get; set; }
}

public class StaffPositionDto
{
    public Position Key { get; set; }
    public string Name { get; set; } = "";
}

public class StaffListDto
{
    public List<StaffDto> Items { get; set; } = new();
    /// <summary>v2.27 可选的分公司（启用的）</summary>
    public List<BranchOption> Branches { get; set; } = new();
    public List<string> Departments { get; set; } = new();
    /// <summary>助理能分给别人的岗位</summary>
    public List<StaffPositionDto> Positions { get; set; } = new();
}

// ---------- v2.23 销售转接 ----------

/// <summary>一位销售名下有多少东西</summary>
public class SalesOwnDto
{
    public UserBrief Sales { get; set; } = new();
    /// <summary>v2.24 岗位名、账号是否在用（销售主管的「人员管理」里显示）</summary>
    public string PositionName { get; set; } = "";
    public bool Enabled { get; set; } = true;
    public int OpenOrders { get; set; }
    public int ClosedOrders { get; set; }
    public int Customers { get; set; }
    /// <summary>等他报价的收费</summary>
    public int Charges { get; set; }
}

public class SalesHandoverResultDto
{
    public string FromName { get; set; } = "";
    public string ToName { get; set; } = "";
    public int Orders { get; set; }
    public int Customers { get; set; }
    public int Charges { get; set; }
    public bool Disabled { get; set; }
    public DateTime Time { get; set; }
}

/// <summary>转接页：这位销售名下的 + 可以接手的人</summary>
public class SalesHandoverInfoDto
{
    public SalesOwnDto From { get; set; } = new();
    public List<SalesOwnDto> Candidates { get; set; } = new();
}
