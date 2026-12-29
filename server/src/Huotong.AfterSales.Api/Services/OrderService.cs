using System.Data;
using System.Globalization;
using System.Text.RegularExpressions;
using Huotong.AfterSales.Api.Data;
using Huotong.AfterSales.Api.Domain;
using Huotong.AfterSales.Api.Dtos;
using Huotong.AfterSales.Api.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace Huotong.AfterSales.Api.Services;

public class OrderQuery
{
    public string? Status { get; set; }
    public string? Keyword { get; set; }
    public string? Issue { get; set; }
    public int? AssigneeId { get; set; }
    public string? ServiceType { get; set; }
    public string? From { get; set; }
    public string? To { get; set; }
    /// <summary>true / false：按是否已定价过滤</summary>
    public string? PriceSet { get; set; }
    /// <summary>v2.4 Repair / Install：按工单种类过滤；不传 = 全部</summary>
    public string? Kind { get; set; }
    /// <summary>true：只返回有待审批申请的工单</summary>
    public bool? PendingRequest { get; set; }
    /// <summary>v2.23 销售用：created = 只看自己建的；shared = 只看分享 / 转接给自己的</summary>
    public string? Mine { get; set; }
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 20;
}

public partial class OrderService
{
    private static readonly OrderStatus[] Doing = { OrderStatus.Accepted, OrderStatus.InProgress, OrderStatus.OnHold };

    private readonly AppDbContext _db;
    private readonly IClock _clock;
    private readonly OrderViewBuilder _view;
    private readonly FileService _files;
    private readonly INotifier _notifier;
    private readonly ILogger<OrderService> _logger;
    /// <summary>微信订阅消息提醒（v1.4）；不传 = 不发</summary>
    private readonly ISubscribeNotifier _subscribe;

    public OrderService(AppDbContext db, IClock clock, OrderViewBuilder view, FileService files, INotifier notifier, ILogger<OrderService> logger,
        ISubscribeNotifier? subscribe = null)
    {
        _db = db;
        _clock = clock;
        _view = view;
        _files = files;
        _notifier = notifier;
        _logger = logger;
        _subscribe = subscribe ?? NullSubscribeNotifier.Instance;
    }

    // ---------- 列表 ----------

    public async Task<ListResult<OrderListItem>> Hall(string? filter, CurrentUser user)
    {
        var orders = await _view.Orders().Where(o => o.Status == OrderStatus.Pending).ToListAsync();
        var counts = new Dictionary<string, int>
        {
            ["all"] = orders.Count,
            ["urgent"] = orders.Count(o => o.Urgency == Urgency.Urgent),
            ["onsite"] = orders.Count(o => o.ServiceType == ServiceType.Onsite),
            ["remote"] = orders.Count(o => o.ServiceType != ServiceType.Onsite),
        };
        IEnumerable<WorkOrder> q = (filter ?? "all").ToLowerInvariant() switch
        {
            "urgent" => orders.Where(o => o.Urgency == Urgency.Urgent),
            "onsite" => orders.Where(o => o.ServiceType == ServiceType.Onsite),
            "remote" => orders.Where(o => o.ServiceType != ServiceType.Onsite),
            "all" or "" => orders,
            _ => throw BizException.BadRequest("筛选条件不正确")
        };
        q = HallOrder(q);
        return new ListResult<OrderListItem> { Items = await _view.BuildList(q, user), Counts = counts };
    }

    public static IEnumerable<WorkOrder> HallOrder(IEnumerable<WorkOrder> q) =>
        q.OrderBy(o => o.Urgency == Urgency.Urgent ? 0 : 1).ThenByDescending(o => o.CreatedAt).ThenByDescending(o => o.Id);

    private static int MinePriority(OrderStatus s) => s switch
    {
        OrderStatus.InProgress => 0,
        OrderStatus.Accepted => 1,
        OrderStatus.OnHold => 2,
        OrderStatus.Submitted => 3,
        OrderStatus.Closed => 4,
        _ => 5
    };

    private static DateTime SortTime(WorkOrder o) => o.ClosedAt ?? o.SubmittedAt ?? o.ClaimedAt ?? o.CreatedAt;

    /// <summary>
    /// 我的工单：本人是负责人 / 协助人 / 已退出（v1.3）的工单，不含已作废、待认领。
    /// doing / check / closed 只含本人是负责人或协助人的；former = 本人已退出的（按退出时间倒序）；all = 前三组 + former（排在最后）。
    /// </summary>
    /// <summary>v2.4 按种类分页签：先数出两种各有多少（kinds），再按 kind 过滤</summary>
    private static List<WorkOrder> ByKind(List<WorkOrder> all, string? kind, out Dictionary<string, int> kinds)
    {
        kinds = new Dictionary<string, int>
        {
            ["repair"] = all.Count(o => o.Kind == OrderKind.Repair),
            ["install"] = all.Count(o => o.Kind == OrderKind.Install),
        };
        var k = ParseEnum<OrderKind>(kind, "工单种类");
        return k == null ? all : all.Where(o => o.Kind == k).ToList();
    }

    public async Task<ListResult<OrderListItem>> Mine(CurrentUser user, string? group, string? kind = null)
    {
        var all = await _view.Orders()
            .Where(o => (o.AssigneeId == user.Id || o.Assistants.Any(a => a.EngineerId == user.Id) || o.Exits.Any(x => x.EngineerId == user.Id))
                        && o.Status != OrderStatus.Voided && o.Status != OrderStatus.Pending)
            .ToListAsync();
        all = ByKind(all, kind, out var kinds);
        // 不变量 I2 保证一张单不会同时落在两堆里；万一同时有，按负责人 / 协助人对待
        var orders = all.Where(o => OrderViewBuilder.RoleIn(o, user.Id) != null).ToList();
        var former = all.Where(o => OrderViewBuilder.RoleIn(o, user.Id) == null)
            .OrderByDescending(o => o.Exits.Where(x => x.EngineerId == user.Id).Select(x => x.ExitedAt).FirstOrDefault())
            .ThenByDescending(o => o.Id).ToList();
        var counts = new Dictionary<string, int>
        {
            ["doing"] = orders.Count(o => Doing.Contains(o.Status)),
            ["check"] = orders.Count(o => o.Status == OrderStatus.Submitted),
            ["closed"] = orders.Count(o => o.Status == OrderStatus.Closed),
            ["former"] = former.Count,
            ["all"] = orders.Count + former.Count,
            ["repair"] = kinds["repair"], ["install"] = kinds["install"],
        };
        static IEnumerable<WorkOrder> Sorted(IEnumerable<WorkOrder> xs) =>
            xs.OrderBy(o => MinePriority(o.Status)).ThenByDescending(SortTime).ThenByDescending(o => o.Id);
        IEnumerable<WorkOrder> q = (group ?? "all").ToLowerInvariant() switch
        {
            "doing" => Sorted(orders.Where(o => Doing.Contains(o.Status))),
            "check" => Sorted(orders.Where(o => o.Status == OrderStatus.Submitted)),
            "closed" => Sorted(orders.Where(o => o.Status == OrderStatus.Closed)),
            "former" => former,
            "all" or "" => Sorted(orders).Concat(former),
            _ => throw BizException.BadRequest("分组参数不正确")
        };
        return new ListResult<OrderListItem> { Items = await _view.BuildList(q, user), Counts = counts };
    }

    public async Task<ListResult<OrderListItem>> Created(CurrentUser user, string? group, string? kind = null)
    {
        // v2.26 销售主管：看全部工单（售后自己建、没分享给销售的也看得到）；v2.23 普通销售看归自己的（自己建的 + 分享 / 转接给自己的）
        var isSales = user.Role == Role.Sales;
        var orders = await _view.Orders()
            .Where(o => ((isSales ? o.SalesId == user.Id : o.CreatorId == user.Id) || user.SalesManager) && o.Status != OrderStatus.Voided)
            .OrderByDescending(o => o.CreatedAt).ThenByDescending(o => o.Id)
            .ToListAsync();
        orders = ByKind(orders, kind, out var kinds);
        var counts = new Dictionary<string, int>
        {
            ["repair"] = kinds["repair"], ["install"] = kinds["install"],
            ["all"] = orders.Count,
            ["wait"] = orders.Count(o => o.Status == OrderStatus.Pending),
            ["doing"] = orders.Count(o => Doing.Contains(o.Status)),
            ["check"] = orders.Count(o => o.Status == OrderStatus.Submitted),
            ["closed"] = orders.Count(o => o.Status == OrderStatus.Closed),
        };
        IEnumerable<WorkOrder> q = (group ?? "all").ToLowerInvariant() switch
        {
            "wait" => orders.Where(o => o.Status == OrderStatus.Pending),
            "doing" => orders.Where(o => Doing.Contains(o.Status)),
            "check" => orders.Where(o => o.Status == OrderStatus.Submitted),
            "closed" => orders.Where(o => o.Status == OrderStatus.Closed),
            "all" or "" => orders,
            _ => throw BizException.BadRequest("分组参数不正确")
        };
        return new ListResult<OrderListItem> { Items = await _view.BuildList(q, user), Counts = counts };
    }

    public static DateOnly? ParseDate(string? s, string label)
    {
        if (string.IsNullOrWhiteSpace(s)) return null;
        if (DateOnly.TryParseExact(s.Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d)) return d;
        throw BizException.BadRequest($"{label}格式应为 yyyy-MM-dd");
    }

    public static TEnum? ParseEnum<TEnum>(string? s, string label) where TEnum : struct, Enum
    {
        if (string.IsNullOrWhiteSpace(s)) return null;
        if (Enum.TryParse<TEnum>(s.Trim(), true, out var v) && Enum.IsDefined(v)) return v;
        throw BizException.BadRequest($"{label}不正确");
    }

    private IQueryable<WorkOrder> ApplyKeyword(IQueryable<WorkOrder> q, string? keyword)
    {
        if (string.IsNullOrWhiteSpace(keyword)) return q;
        var k = keyword.Trim();
        // v1.3：项目编号 + 任意一台设备的名称 / 编号 / 型号（子查询，不需要 Include）；旧单的型号、序列号已回填进设备表。
        // 另外匹配设备汇总文字 DeviceText：名称与型号分开存，照着列表上显示的「高压反应釜 HTR-250」整串搜也要能搜到
        return q.Where(o => o.OrderNo.Contains(k) || o.CustomerName.Contains(k)
                            || (o.ProjectNo != null && o.ProjectNo.Contains(k))
                            || o.DeviceText.Contains(k)
                            || o.Devices.Any(d => d.Name.Contains(k) || d.Sn.Contains(k) || d.Model.Contains(k)));
    }

    public async Task<PagedOrders> Query(OrderQuery p, CurrentUser user)
    {
        bool? priceSet = null;
        if (!string.IsNullOrWhiteSpace(p.PriceSet))
        {
            if (!bool.TryParse(p.PriceSet.Trim(), out var ps)) throw BizException.BadRequest("定价筛选不正确");
            priceSet = ps;
        }
        var status = ParseEnum<OrderStatus>(p.Status, "状态");
        var issue = ParseEnum<IssueType>(p.Issue, "异常类型");
        var serviceType = ParseEnum<ServiceType>(p.ServiceType, "维修类型");
        var from = ParseDate(p.From, "开始日期");
        var to = ParseDate(p.To, "结束日期");
        var page = Math.Max(1, p.Page);
        var size = Math.Clamp(p.PageSize, 1, 200);

        var kind = ParseEnum<OrderKind>(p.Kind, "工单种类");
        // v2.23 普通销售只看归自己的；mine = created 只看自己建的，shared 只看分享 / 转接给自己的
        var mineOnly = user.Role == Role.Sales && !user.SalesManager;
        IQueryable<WorkOrder> Scope(IQueryable<WorkOrder> src)
        {
            if (mineOnly) src = src.Where(o => o.SalesId == user.Id);
            if (user.Role == Role.Sales && p.Mine == "created") src = src.Where(o => o.SalesId == user.Id && o.CreatorId == user.Id);
            if (user.Role == Role.Sales && p.Mine == "shared") src = src.Where(o => o.SalesId == user.Id && o.CreatorId != user.Id);
            return src;
        }
        var keywordQ = ApplyKeyword(Scope(_db.Orders.AsQueryable()), p.Keyword);
        // 两个页签上的数量：只受 keyword 影响，不含已作废
        var kindCounts = await keywordQ.Where(o => o.Status != OrderStatus.Voided).GroupBy(o => o.Kind)
            .Select(g => new { g.Key, Count = g.Count() }).ToListAsync();
        var baseQ = kind == null ? keywordQ : keywordQ.Where(o => o.Kind == kind);
        // counts 只受 keyword 影响
        var statusCounts = await baseQ.GroupBy(o => o.Status).Select(g => new { g.Key, Count = g.Count() }).ToListAsync();
        var counts = new Dictionary<string, int>
        {
            ["all"] = statusCounts.Where(x => x.Key != OrderStatus.Voided).Sum(x => x.Count)
        };
        foreach (var s in new[] { OrderStatus.Pending, OrderStatus.Accepted, OrderStatus.InProgress, OrderStatus.OnHold, OrderStatus.Submitted, OrderStatus.Closed })
            counts[s.ToString()] = statusCounts.FirstOrDefault(x => x.Key == s)?.Count ?? 0;

        counts["repair"] = kindCounts.FirstOrDefault(x => x.Key == OrderKind.Repair)?.Count ?? 0;
        counts["install"] = kindCounts.FirstOrDefault(x => x.Key == OrderKind.Install)?.Count ?? 0;

        var q = ApplyKeyword(Scope(_view.Orders()), p.Keyword);
        if (kind != null) q = q.Where(o => o.Kind == kind);
        q = status == null ? q.Where(o => o.Status != OrderStatus.Voided) : q.Where(o => o.Status == status);
        if (p.AssigneeId != null) q = q.Where(o => o.AssigneeId == p.AssigneeId);
        if (serviceType != null) q = q.Where(o => o.ServiceType == serviceType);
        if (from != null) { var f = from.Value.ToDateTime(TimeOnly.MinValue); q = q.Where(o => o.CreatedAt >= f); }
        if (to != null) { var t = to.Value.AddDays(1).ToDateTime(TimeOnly.MinValue); q = q.Where(o => o.CreatedAt < t); }
        if (priceSet != null) q = q.Where(o => o.PriceSet == priceSet);
        if (p.PendingRequest == true)
            q = q.Where(o => _db.OrderRequests.Any(r => r.OrderId == o.Id && r.Status == RequestStatus.Pending));

        var orders = await q.OrderByDescending(o => o.CreatedAt).ThenByDescending(o => o.Id).ToListAsync();
        var items = await _view.BuildList(orders, user);
        if (issue != null) items = items.Where(i => i.Issues.Contains(issue.Value)).ToList();
        return new PagedOrders
        {
            Items = items.Skip((page - 1) * size).Take(size).ToList(),
            Total = items.Count, Page = page, PageSize = size, Counts = counts
        };
    }

    public async Task<List<RecentCustomerDto>> RecentCustomers(CurrentUser user)
    {
        var orders = await _db.Orders.AsNoTracking().Include(o => o.Devices).Where(o => o.SalesId == user.Id)
            .OrderByDescending(o => o.CreatedAt).ThenByDescending(o => o.Id).Take(200).ToListAsync();
        return orders.GroupBy(o => o.CustomerName.Trim()).Select(g => g.First()).Take(5).Select(o => new RecentCustomerDto
        {
            CustomerName = o.CustomerName, ContactName = o.ContactName, ContactPhone = o.ContactPhone, Address = o.Address,
            Latitude = o.Latitude ?? 0, Longitude = o.Longitude ?? 0, DeviceModel = o.DeviceModel, DeviceSn = o.DeviceSn,
            SatDate = o.SatDate, SatSigned = o.SatSigned, ProjectNo = o.ProjectNo,
            Devices = o.Devices.OrderBy(d => d.Seq).ThenBy(d => d.Id)
                .Select(d => new DeviceItemDto { Name = d.Name, Sn = d.Sn, Model = d.Model }).ToList()
        }).ToList();
    }

    public Task<OrderDetail> Detail(int id, CurrentUser user) => _view.BuildDetail(id, user);

    // ---------- 新建 ----------

    private static readonly Regex PhoneRe = new(@"^[0-9\-]{7,20}$", RegexOptions.Compiled);

    private static string Req(string? v, string label, int max = 200)
    {
        if (string.IsNullOrWhiteSpace(v)) throw BizException.BadRequest($"请填写{label}");
        var s = v.Trim();
        if (s.Length > max) throw BizException.BadRequest($"{label}不能超过 {max} 个字");
        return s;
    }

    private static string? Opt(string? v, string label, int max = 200)
    {
        if (string.IsNullOrWhiteSpace(v)) return null;
        var s = v.Trim();
        if (s.Length > max) throw BizException.BadRequest($"{label}不能超过 {max} 个字");
        return s;
    }

    public async Task<OrderDetail> Create(CreateOrderRequest r, CurrentUser user)
    {
        // v2.4 安装调试工单：售后（工程师 / 主管）建单，固定上门、不收费；来源、问题类型、紧急程度不用选
        var kind = ParseEnum<OrderKind>(r.Kind, "工单种类") ?? OrderKind.Repair;
        var install = kind == OrderKind.Install;
        if (install)
        {
            if (user.Role == Role.Sales) throw BizException.Forbidden("安装调试工单由售后建单");
            if (user.Role == Role.Supervisor && r.AssigneeId == null) throw BizException.BadRequest("请指定负责工程师");
            r.ServiceType = ServiceType.Onsite;
            r.Source ??= OrderSource.CustomerDirect;
            r.ProblemType ??= ProblemType.Consult;
            r.Urgency ??= Urgency.Normal;
        }
        if (r.Source == null) throw BizException.BadRequest("请选择工单来源");
        if (r.ProblemType == null) throw BizException.BadRequest("请选择问题类型");
        if (r.Urgency == null) throw BizException.BadRequest("请选择紧急程度");
        if (r.ServiceType == null) throw BizException.BadRequest("请选择维修类型");
        var customer = Req(r.CustomerName, "客户单位", 100);
        var contact = Req(r.ContactName, "联系人", 50);
        var phone = Req(r.ContactPhone, "联系电话", 40).Replace(" ", "");
        if (!PhoneRe.IsMatch(phone)) throw BizException.BadRequest("联系电话格式不正确");
        // v2.0：只有上门要客户地址（要去现场、要算打卡距离）；远程和返厂可以不填
        var address = r.ServiceType == ServiceType.Onsite ? Req(r.Address, "客户地址", 200) : Opt(r.Address, "客户地址", 200) ?? "";
        if (r.ServiceType == ServiceType.Onsite && (r.Latitude == null || r.Longitude == null))
            throw BizException.BadRequest("现场工单请在地图上选择客户地址");
        if (r.Latitude is < -90 or > 90 || r.Longitude is < -180 or > 180) throw BizException.BadRequest("经纬度不正确");
        // v1.3 设备资料：必填只有项目编号与「是否已完成 SAT」；设备可多台（可为 0 台）；时间选填
        var projectNo = Req(r.ProjectNo, "项目编号", 50);
        var devices = DeviceRules.Normalize(r);
        DeviceRules.Validate(devices);
        if (r.SatSigned == null) throw BizException.BadRequest("请选择是否已完成 SAT");
        var sat = DeviceRules.ParseSatDate(r.SatDate, r.SatSigned.Value);
        // 安装调试没有故障信息：故障现象一栏放安装说明（列表、提醒里显示用）
        var faultTime = install ? "" : Req(r.FaultTime, "发生时间", 50);
        var symptom = install ? Opt(r.InstallNote, "安装说明", 1000) ?? "客户现场安装调试" : Req(r.Symptom, "故障现象/报错", 1000);
        var tried = install ? "" : Req(r.CustomerTried, "客户已尝试的操作", 500);
        var env = install ? "" : Req(r.SiteEnvironment, "现场环境条件", 500);
        // v1.2：attachments（新）与 photoFileIds（v1.1 客户端）并存；同一 fileId 两处都有时按 attachments 处理
        foreach (var it in NormalizeAttachments(r.Attachments) ?? new())
        {
            var formDenied = AttachmentRules.FormDenied(it.Type, r.ServiceType!.Value, kind);
            if (formDenied != null) throw formDenied;
        }
        var attItems = NormalizeAttachments(r.Attachments) ?? throw BizException.BadRequest("附件不存在，请重新上传");
        var attIds = attItems.Select(x => x.FileId).ToHashSet();
        var photoIds = (r.PhotoFileIds ?? new List<int>()).Distinct().Where(x => !attIds.Contains(x)).ToList();
        if (photoIds.Count > 9) throw BizException.BadRequest("现场照片/视频最多 9 个");
        if (attItems.Count + photoIds.Count > AttachmentRules.Limit) throw BizException.BadRequest($"附件最多 {AttachmentRules.Limit} 个");
        if (attItems.Any(x => x.Restricted) && !AttachmentRules.CanRestrict(user)) throw BizException.Forbidden(AttachmentRules.RestrictDenied);

        var me = await _view.LoadEmployee(user.Id);
        var now = _clock.Now;
        var (city, region) = AddressParser.Parse(address);
        // v2.27 工单归建单人所在的分公司；总部的人建单要选一个（只有一个分公司时自动归它）
        var branchId = await BranchRules.Resolve(_db, r.BranchId, me.BranchId, "这张工单");
        // 安装调试：工程师建的归本人；主管建的归指定的工程师。建完直接「待启动」，不进接单大厅
        Employee? lead = null;
        if (install)
            lead = user.Role == Role.Engineer ? me
                : await _db.Employees.FirstOrDefaultAsync(e => e.Id == r.AssigneeId && e.Role == Role.Engineer && e.Enabled)
                  ?? throw BizException.BadRequest("所选工程师不存在或已停用");

        Employee? shareTo = null;
        if (me.Role != Role.Sales && r.ShareSalesId != null)
        {
            shareTo = await _db.Employees.FirstOrDefaultAsync(e => e.Id == r.ShareSalesId && e.Role == Role.Sales && e.Enabled)
                      ?? throw BizException.BadRequest("所选销售不存在或已停用");
            if (shareTo.BranchId != branchId) throw BizException.BadRequest("只能分享给这张工单所属分公司的销售");
        }

        var order = new WorkOrder
        {
            BranchId = branchId,
            Kind = kind, AssigneeId = lead?.Id, ClaimedAt = lead == null ? null : now,
            Status = install ? OrderStatus.Accepted : OrderStatus.Pending, Source = r.Source.Value, ProblemType = r.ProblemType.Value, Urgency = r.Urgency.Value,
            ServiceType = r.ServiceType.Value, CustomerName = customer, ContactName = contact, ContactPhone = phone,
            Address = address, City = city, Region = region, Latitude = r.Latitude, Longitude = r.Longitude,
            // DeviceModel / DeviceSn 是兼容列（旧客户端读）：第一台设备的 title / 编号；展示与搜索一律用 DeviceText 与设备表
            DeviceModel = devices.Count == 0 ? "" : DeviceRules.Title(devices[0]), DeviceSn = devices.Count == 0 ? "" : devices[0].Sn,
            DeviceText = DeviceRules.Summary(devices), SatDate = sat, SatSigned = r.SatSigned.Value, ProjectNo = projectNo,
            FaultTime = faultTime, Symptom = symptom, CustomerTried = tried, SiteEnvironment = env,
            CustomerRequest = Opt(r.CustomerRequest, "客户诉求与限制", 500),
            // v1.1：建单不定价（忽略请求里的 price），由主管在详情中定价
            // v2.4：安装调试不收费，建单时就记为 0 元
            Price = 0, PriceSet = install, PriceSetAt = install ? now : null,
            CreatorId = me.Id, CreatedAt = now,
            // v2.23 销售建的单归他自己；售后建的可以顺手分享给一位销售
            SalesId = me.Role == Role.Sales ? me.Id : shareTo?.Id,
            SalesSharedById = shareTo?.Id == null ? null : me.Id, SalesSharedAt = shareTo == null ? null : now,
        };

        // 工单号：事务内取当日最大号；唯一索引冲突时重试
        for (var attempt = 0; ; attempt++)
        {
            await using var tx = await _db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
            try
            {
                var demo = _db.DemoView == true;
                var prefix = OrderNoGenerator.Prefix(now, demo);
                var max = await _db.Orders.IgnoreQueryFilters().Where(o => o.OrderNo.StartsWith(prefix))
                    .OrderByDescending(o => o.OrderNo).Select(o => o.OrderNo).FirstOrDefaultAsync();
                order.OrderNo = OrderNoGenerator.Next(now, max, demo);
                // 设备清单随工单一起写入（重试时重建，避免沿用上一次失败尝试留下的主键）
                order.Devices = devices.Select(d => new OrderDevice { Seq = d.Seq, Name = d.Name, Sn = d.Sn, Model = d.Model }).ToList();
                _db.Orders.Add(order);
                await _db.SaveChangesAsync();
                await _files.Attach(photoIds, order.Id, FileCategory.OrderPhoto, user, "现场照片");
                // 建单时的附件不另写状态记录（已有「建单」记录）
                Mount(await LoadNewAttachments(attItems, user), attItems, order.Id, order.ServiceType);
                if (install)
                    AddLog(order, me, $"{me.Name} 建单（安装调试），由 {(lead!.Id == me.Id ? "本人" : lead.Name)} 负责 → {EnumText.Status(order.Status)}", order.Status, now);
                else
                    AddLog(order, me, order.Urgency == Urgency.Urgent ? $"{me.Name} 建单 · 紧急" : $"{me.Name} 建单", OrderStatus.Pending, now);
                if (shareTo != null)
                    AddLog(order, me, $"{me.Name} 把工单分享给销售 {shareTo.Name}", order.Status, now, LogKind.Info);
                await _db.SaveChangesAsync();
                await tx.CommitAsync();
                break;
            }
            catch (DbUpdateException) when (attempt < 5)
            {
                await tx.RollbackAsync();
                _db.ChangeTracker.Clear();
                order.Id = 0;
                order.Logs.Clear();
            }
        }

        if (shareTo != null) await Push(order, me, now, SharedTitle, $"{me.Name}把这张工单分享给你", shareTo);
        if (install)
        {
            // 主管替工程师建的：提醒这位工程师
            if (lead!.Id != me.Id)
            {
                await _notifier.NotifyAsync("工单指派提醒",
                    $"{me.Name} 新建安装调试工单 **{order.CustomerName}**（{order.OrderNo}），由 {lead.Name} 负责。", new[] { lead.Phone });
                await Push(order, me, now, "新工单指派给你", $"{me.Name}新建安装调试工单，由你负责", lead);
            }
            return await _view.BuildDetail(order.Id, user);
        }
        if (order.Urgency == Urgency.Urgent)
        {
            await _notifier.NotifyAsync("紧急工单待认领",
                $"**{order.CustomerName}**（{order.OrderNo}）\n\n{order.DeviceText} · {order.Symptom}\n\n{EnumText.Service(order.ServiceType)} · {order.Region} · 建单人 {me.Name}");
        }
        // v1.4：非主管建单 → 提醒主管去指派
        if (me.Role != Role.Supervisor)
            await PushSupervisors(order, me, now, "新工单待指派",
                (order.Urgency == Urgency.Urgent ? "【紧急】" : "") + $"{me.Name}新建{EnumText.Service(order.ServiceType)}工单，待指派");
        return await _view.BuildDetail(order.Id, user);
    }

    // ---------- 公共 ----------

    private static readonly OrderStatus[] Active = { OrderStatus.Accepted, OrderStatus.InProgress };

    /// <summary>所有工单动作、附件接口、返厂节点共用的加载：带协助人与退出记录（v1.3，判断「已退出」要用）</summary>
    private async Task<WorkOrder> Load(int id) =>
        await _db.Orders.Include(o => o.Assignee).Include(o => o.Creator).Include(o => o.Sales)
            .Include(o => o.Assistants).ThenInclude(a => a.Engineer)
            .Include(o => o.Exits)
            .FirstOrDefaultAsync(o => o.Id == id) ?? throw BizException.NotFound("工单不存在");

    private void AddLog(WorkOrder o, Employee actor, string text, OrderStatus to, DateTime time, LogKind kind = LogKind.Status) =>
        _db.StatusLogs.Add(new StatusLog { Order = o, OrderId = o.Id, ActorId = actor.Id, Text = text, ToStatus = to, Time = time, Kind = kind });

    private async Task<List<string>> SupervisorPhones(WorkOrder o) =>
        await _db.Employees.SupervisorsOf(o.BranchId).Where(e => e.Enabled).Select(e => e.Phone).ToListAsync();

    /// <summary>负责人 + 协助人的手机号（通知 @ 用）</summary>
    private static List<string> ParticipantPhones(WorkOrder o)
    {
        var phones = new List<string>();
        if (o.Assignee != null) phones.Add(o.Assignee.Phone);
        phones.AddRange(o.Assistants.Where(a => a.Engineer != null).Select(a => a.Engineer!.Phone));
        return phones;
    }

    /// <summary>本单今天未离场（现场计时中）的到场配对，按到场时间正序</summary>
    private async Task<List<PunchPair>> RunningPairs(int orderId, DateTime now)
    {
        var punches = await _db.Punches.Where(p => p.OrderId == orderId)
            .Select(p => new PunchInfo(p.Id, p.OrderId, p.EngineerId, p.Kind, p.Time, p.OutOfRange, p.IsSupplement)).ToListAsync();
        return PunchCalculator.Pair(punches).Where(p => p.IsRunning(now.Date)).OrderBy(p => p.Arrive.Time).ToList();
    }

    /// <summary>
    /// 申请的系统自动撤销（CHANGES-v1.1 §3.2）：在每个会改变工单状态 / 负责人 / 协助人的动作里、修改完成后保存前调用。
    /// 不写状态记录、不通知。
    /// </summary>
    private async Task AutoCancelRequests(WorkOrder o, DateTime now, int? oldLeadId = null, string? holdReply = null)
    {
        var pending = (await _db.OrderRequests.Where(r => r.OrderId == o.Id && r.Status == RequestStatus.Pending).ToListAsync())
            .Where(r => r.Status == RequestStatus.Pending).ToList();
        void Cancel(OrderRequest r, string reply)
        {
            if (r.Status != RequestStatus.Pending) return;
            r.Status = RequestStatus.Cancelled;
            r.DeciderId = null;
            r.DecidedAt = now;
            r.Reply = reply;
        }
        if (oldLeadId != null && oldLeadId != o.AssigneeId)
            // v2.32 补卡申请跟人走、不跟负责人身份走：换了负责人，原来那个人的缺卡还在，申请留着
            foreach (var r in pending.Where(r => r.RequesterId == oldLeadId && r.Type != OrderRequestType.SupplementPunch)) Cancel(r, "负责人已变更");
        if (!Active.Contains(o.Status))
            foreach (var r in pending.Where(r => r.Type == OrderRequestType.Hold)) Cancel(r, holdReply ?? "工单状态已变化");
        if (o.Status is OrderStatus.Submitted or OrderStatus.Closed or OrderStatus.Voided)
            foreach (var r in pending.Where(r => r.Type == OrderRequestType.AddAssistant)) Cancel(r, "工单状态已变化");
        // v2.0 升级服务方式的申请：工单不在待启动 / 处理中了（暂停、提交完工、闭环、作废）就自动撤销
        if (!Active.Contains(o.Status))
            foreach (var r in pending.Where(r => r.Type == OrderRequestType.Escalate)) Cancel(r, "工单状态已变化");
        // v2.30 删除申请：闭环后不能再删，自动撤销（作废的单还可以删）
        if (o.Status == OrderStatus.Closed)
            foreach (var r in pending.Where(r => r.Type == OrderRequestType.DeleteOrder)) Cancel(r, "工单已闭环");
        // v2.29 修改设备资料的申请：闭环 / 作废后不能再改，自动撤销
        if (o.Status is OrderStatus.Closed or OrderStatus.Voided)
            foreach (var r in pending.Where(r => r.Type == OrderRequestType.EditDevice)) Cancel(r, "工单状态已变化");
        foreach (var r in pending.Where(r => r.Type == OrderRequestType.AddAssistant && r.TargetEngineerId != null
                     && (r.TargetEngineerId == o.AssigneeId || o.Assistants.Any(a => a.EngineerId == r.TargetEngineerId))))
            Cancel(r, "已是本单参与人");
    }

    // ---------- 工程师动作 ----------

    public async Task<OrderDetail> Claim(int id, CurrentUser user)
    {
        var o = await Load(id);
        if (o.Status == OrderStatus.Voided) throw BizException.Conflict("工单已作废");
        if (o.Status != OrderStatus.Pending) throw BizException.Conflict("工单已被他人认领");
        var me = await _view.LoadEmployee(user.Id);
        var now = _clock.Now;
        var to = OrderStateMachine.Apply(o.Status, OrderAction.Claim);
        // 条件更新防并发：只有仍为 Pending 才能成功
        var rows = await _db.Orders.Where(x => x.Id == id && x.Status == OrderStatus.Pending)
            .ExecuteUpdateAsync(s => s.SetProperty(x => x.Status, to).SetProperty(x => x.AssigneeId, me.Id).SetProperty(x => x.ClaimedAt, now));
        if (rows == 0) throw BizException.Conflict("工单已被他人认领");
        await _db.Entry(o).ReloadAsync();
        AddLog(o, me, $"{me.Name} 认领 → {EnumText.Status(to)}", to, now);
        await _db.SaveChangesAsync();
        return await _view.BuildDetail(id, user);
    }

    private static void EnsureAssignee(WorkOrder o, CurrentUser user)
    {
        if (o.AssigneeId != user.Id) throw BizException.Forbidden("只有负责工程师可以操作");
    }

    public async Task<OrderDetail> Appointment(int id, AppointmentRequest r, CurrentUser user)
    {
        // v1.3 验收补充：进写锁，与「确认接手 / 改派」排队——否则原负责人的预约与对方确认接手同时到达时，
        // 会在他退出之后落下一条他的预约记录
        await using var tx = await WriteLock();
        var o = await Load(id);
        EnsureAssignee(o, user);
        if (o.Status is not (OrderStatus.Accepted or OrderStatus.InProgress))
            throw BizException.Conflict($"工单当前为「{EnumText.Status(o.Status)}」，不能预约");
        if (r.AppointmentTime == null) throw BizException.BadRequest("请选择预约时间");
        var me = await _view.LoadEmployee(user.Id);
        var now = _clock.Now;
        var t = r.AppointmentTime.Value;
        o.AppointmentTime = new DateTime(t.Year, t.Month, t.Day, t.Hour, t.Minute, 0);
        AddLog(o, me, $"{me.Name} 预约 {TimeText.MdHm(o.AppointmentTime.Value)}", o.Status, now);
        await _db.SaveChangesAsync();
        await tx.CommitAsync();
        return await _view.BuildDetail(id, user);
    }

    public async Task<OrderDetail> Start(int id, CurrentUser user)
    {
        // v1.3 验收补充：进写锁（理由同 Appointment）——否则可能在原负责人退出之后把工单改成「处理中」
        await using var tx = await WriteLock();
        var o = await Load(id);
        EnsureAssignee(o, user);
        if (o.Status == OrderStatus.OnHold) throw BizException.Conflict("工单已暂停搁置，恢复后才能开始处理");
        if (o.ServiceType == ServiceType.Factory) throw BizException.Conflict("返厂工单记录「工厂收货」后自动开始处理");
        if (o.ServiceType == ServiceType.Onsite) throw BizException.Conflict("现场工单请到场打卡后自动开始");
        var to = OrderStateMachine.Apply(o.Status, OrderAction.Start);
        await EnsureChargeNotPending(id);
        var me = await _view.LoadEmployee(user.Id);
        var now = _clock.Now;
        o.Status = to;
        o.StartedAt ??= now;
        AddLog(o, me, $"{me.Name} 开始处理 → {EnumText.Status(to)}", to, now);
        await _db.SaveChangesAsync();
        await tx.CommitAsync();
        return await _view.BuildDetail(id, user);
    }

    public async Task<OrderDetail> Complete(int id, CompleteRequest r, CurrentUser user)
    {
        // v1.3：进写锁，与「确认接手 / 撤回 / 改派」排队
        await using var tx = await WriteLock();
        var o = await Load(id);
        EnsureAssignee(o, user);
        // 有待确认的转交时直接拦截（不自动撤销）：因此待验收 / 已闭环的工单上不可能有待确认的转交
        if (o.PendingTransferToId != null) throw BizException.Conflict("本单有待确认的转交，请先撤回转交后再提交完工");
        if (o.Status == OrderStatus.OnHold) throw BizException.Conflict("工单已暂停搁置，恢复后才能提交完工");
        if (o.ServiceType == ServiceType.Factory
            && !await _db.FactoryRecords.AnyAsync(x => x.OrderId == id && x.Node == FactoryNode.ShippedBack))
            throw BizException.Conflict("返厂工单请先记录「寄回客户」再提交完工");
        // v2.2 收费确认没走完不能提交完工；新版客户端（formVersion ≥ 3）还要求先判断过要不要收费
        await EnsureChargeNotPending(id);
        var install = o.Kind == OrderKind.Install;
        if ((r.FormVersion ?? 1) >= 3 && !install && !await _db.OrderCharges.AnyAsync(c => c.OrderId == id))
            throw BizException.BadRequest(ChargeRules.DecideFirst);
        var now = _clock.Now;
        // 现场计时：先判本人（CompletionValidator 抛「请先离场打卡」），再判其他人（协助人或已退出的人，取到场最早的一位）
        var runningPairs = await RunningPairs(id, now);
        var running = runningPairs.Any(p => p.Arrive.EngineerId == user.Id);
        if (o.Status == OrderStatus.InProgress && o.ServiceType == ServiceType.Onsite && !running)
        {
            var other = runningPairs.FirstOrDefault(p => p.Arrive.EngineerId != user.Id);
            if (other != null)
            {
                var name = await _db.Employees.Where(e => e.Id == other.Arrive.EngineerId).Select(e => e.Name).FirstOrDefaultAsync();
                throw BizException.Conflict($"{name}还在现场计时，请其先离场打卡后再提交完工");
            }
        }
        // v2.0：新版客户端（formVersion ≥ 2）按服务方式区分资料；旧版沿用旧规则
        var v2 = install || (r.FormVersion ?? 1) >= 2;
        var beforeIds = v2 && o.ServiceType == ServiceType.Onsite ? (r.BeforePhotoIds ?? new()).Distinct().ToList() : new List<int>();
        var afterIds = v2 && o.ServiceType == ServiceType.Onsite
            ? (r.AfterPhotoIds ?? new()).Distinct().Where(x => !beforeIds.Contains(x)).ToList() : new List<int>();
        var processIds = beforeIds.Count + afterIds.Count > 0
            ? beforeIds.Concat(afterIds).ToList()
            : (r.ProcessPhotoIds ?? new()).Distinct().ToList();
        var signIds = (r.SignaturePhotoIds ?? new()).Distinct().ToList();
        // 维修登记表：上门 = 现场维修登记表，返厂 = 返厂维修登记表；之前在附件里传过的也算
        AttachmentType? formType = install ? AttachmentType.AcceptanceReport : o.ServiceType switch
        {
            ServiceType.Onsite => AttachmentType.OnsiteRepairForm,
            ServiceType.Factory => AttachmentType.FactoryRepairForm,
            _ => null
        };
        var formItems = v2 && formType != null
            ? ((install ? r.AcceptanceIds : r.RepairFormIds) ?? new()).Distinct().Select(x => (FileId: x, Restricted: false, Type: formType.Value)).ToList()
            : new List<(int FileId, bool Restricted, AttachmentType Type)>();
        var existingForms = formType == null ? 0 : await _db.Files.CountAsync(f => f.OrderId == id
            && (f.Category == FileCategory.OrderPhoto || f.Category == FileCategory.Attachment) && f.AttachmentType == formType);
        if (install)
        {
            // v2.4 安装调试：安装调试情况 + 运行状况 + 现场照片 + 验收报告（客户签字版）
            if (o.Status != OrderStatus.InProgress) throw BizException.Conflict("只有处理中的工单可以提交完工");
            if (running) throw BizException.Conflict("请先离场打卡");
            if (string.IsNullOrWhiteSpace(r.InstallSummary)) throw BizException.BadRequest("请填写安装调试情况");
            if (r.RunStatus == null) throw BizException.BadRequest("请选择设备运行状况");
            if (processIds.Count < 1) throw BizException.BadRequest("请至少上传 1 张现场照片");
            if (existingForms + formItems.Count < 1) throw BizException.BadRequest("请上传验收报告（客户签字版）");
        }
        else
            CompletionValidator.Validate(o.Status, o.ServiceType, running,
                new CompletionInput(r.FaultCause, r.Solution, r.RunStatus, processIds.Count, signIds.Count,
                    v2 ? 2 : 1, beforeIds.Count, afterIds.Count, existingForms + formItems.Count, r.CustomerConfirm, r.TestResult));
        if (processIds.Count + signIds.Count > 30) throw BizException.BadRequest("照片数量过多");
        // v2.1：负责人在这张单上至少写过一条工作内容（上门的在离场打卡时已经写了；也可以在这里一起交）
        var workContent = v2 ? WorkLogRules.Clean(r.WorkContent) : null;
        if (v2 && workContent == null && !await _db.WorkLogs.AnyAsync(x => x.OrderId == id && x.EngineerId == user.Id))
            throw BizException.BadRequest(WorkLogRules.CompleteRequired);
        if (formItems.Count > 0 && await AttachmentCount(id) + formItems.Count > AttachmentRules.Limit)
            throw BizException.BadRequest($"附件最多 {AttachmentRules.Limit} 个，请先删除不需要的附件");

        // processPhotoIds / signaturePhotoIds 为最终全集：本单已挂载但未在本次列表中的处理照片/签字件解绑
        var keep = processIds.Concat(signIds).ToHashSet();
        var stale = await _db.Files.Where(f => f.OrderId == id
                && (f.Category == FileCategory.ProcessPhoto || f.Category == FileCategory.Signature))
            .ToListAsync();
        foreach (var f in stale.Where(f => !keep.Contains(f.Id))) f.OrderId = null;
        await _files.Attach(processIds, id, FileCategory.ProcessPhoto, user, "处理照片");
        await _files.Attach(signIds, id, FileCategory.Signature, user, "客户签字件");
        if (v2 && processIds.Count > 0)
        {
            // 记下每张完工照片是维修前还是维修后（只有上门分前后，其他服务方式清空）
            var photos = await _db.Files.Where(f => processIds.Contains(f.Id)).ToListAsync();
            foreach (var f in photos)
                f.PhotoStage = beforeIds.Contains(f.Id) ? "Before" : afterIds.Contains(f.Id) ? "After" : null;
        }
        if (formItems.Count > 0) Mount(await LoadNewAttachments(formItems, user), formItems, id, o.ServiceType);
        if (workContent != null) await WorkLogRules.Upsert(_db, id, user.Id, workContent, now);
        var me = await _view.LoadEmployee(user.Id);
        var to = OrderStateMachine.Apply(o.Status, OrderAction.Complete);
        o.Status = to;
        o.FaultCause = install ? "" : Req(r.FaultCause, "故障原因", 1000);
        o.Solution = install ? Req(r.InstallSummary, "安装调试情况", 1000) : Req(r.Solution, "解决措施", 1000);
        o.OpenIssues = install ? Opt(r.OpenIssues, "遗留问题", 500) : null;
        o.PartsReplaced = Opt(r.PartsReplaced, "更换备件", 500) ?? "";
        o.RunStatus = r.RunStatus;
        if (v2)
        {
            o.CustomerConfirm = o.ServiceType == ServiceType.Remote ? r.CustomerConfirm!.Trim() : null;
            o.TestResult = o.ServiceType == ServiceType.Factory ? Req(r.TestResult, "测试结果", 500) : null;
        }
        o.SubmittedAt = now;
        AddLog(o, me, $"{me.Name} 提交完工 → {EnumText.Status(to)}", to, now);
        await AutoCancelRequests(o, now);
        await _db.SaveChangesAsync();
        await tx.CommitAsync();

        await _notifier.NotifyAsync("工单待验收",
            $"{me.Name} 提交了 **{o.CustomerName}**（{o.OrderNo}）的完工资料，请确认闭环。\n\n运行状况：{EnumText.Run(r.RunStatus!.Value)}", await SupervisorPhones(o));
        await PushSupervisors(o, me, now, "工单待验收", $"{me.Name}提交了完工，请验收");
        return await _view.BuildDetail(id, user);
    }

    // ---------- 主管动作 ----------

    private record AssistantPlan(List<Employee> ToAdd, List<OrderAssistant> ToRemove);

    /// <summary>
    /// 校验协助人最终全集并算出增减（不修改任何数据）。leadId 为（调整后的）负责人。
    /// 新负责人若当前是协助人，不算移除（由调用方转正）。
    /// </summary>
    private async Task<AssistantPlan> PlanAssistants(WorkOrder o, IEnumerable<int> ids, int? leadId, DateTime now)
    {
        var set = ids.Distinct().ToList();
        if (leadId != null && set.Contains(leadId.Value)) throw BizException.BadRequest("协助人不能是负责人");
        var engineers = await _db.Employees.Where(e => set.Contains(e.Id) && e.Role == Role.Engineer && e.Enabled).ToListAsync();
        if (engineers.Count != set.Count) throw BizException.BadRequest("所选协助人不存在或已停用");
        if (set.Count > MaxAssistants) throw BizException.BadRequest("协助人最多 5 人");
        var current = o.Assistants.Where(a => a.EngineerId != leadId).ToList();
        var toRemove = current.Where(a => !set.Contains(a.EngineerId)).OrderBy(a => a.AddedAt).ThenBy(a => a.Id).ToList();
        var toAdd = set.Where(id => current.All(a => a.EngineerId != id)).Select(id => engineers.First(e => e.Id == id)).ToList();
        if (toRemove.Count > 0)
        {
            var running = await RunningPairs(o.Id, now);
            var onSite = toRemove.FirstOrDefault(a => running.Any(p => p.Arrive.EngineerId == a.EngineerId));
            if (onSite != null) throw BizException.Conflict($"{onSite.Engineer?.Name}正在现场计时，请先离场打卡后再移除");
        }
        return new AssistantPlan(toAdd, toRemove);
    }

    public const int MaxAssistants = 5;

    /// <summary>执行协助人增减并写状态记录（先添加后移除）</summary>
    private void ApplyAssistants(WorkOrder o, AssistantPlan plan, Employee me, DateTime now)
    {
        foreach (var e in plan.ToAdd)
        {
            o.Assistants.Add(new OrderAssistant { OrderId = o.Id, EngineerId = e.Id, Engineer = e, AddedById = me.Id, AddedAt = now });
            // 不变量 I2：成为协助人的人不再是「已退出」
            RemoveExit(o, e.Id);
        }
        foreach (var a in plan.ToRemove)
        {
            o.Assistants.Remove(a);
            _db.OrderAssistants.Remove(a);
        }
        if (plan.ToAdd.Count > 0)
            AddLog(o, me, $"{me.Name} 添加协助人 {string.Join("、", plan.ToAdd.Select(e => e.Name))}", o.Status, now, LogKind.Assist);
        if (plan.ToRemove.Count > 0)
            AddLog(o, me, $"{me.Name} 移除协助人 {string.Join("、", plan.ToRemove.Select(a => a.Engineer?.Name))}", o.Status, now, LogKind.Assist);
    }

    private async Task NotifyNewAssistants(WorkOrder o, Employee me, List<Employee> added)
    {
        if (added.Count == 0) return;
        await _notifier.NotifyAsync("工单协助提醒",
            $"{me.Name} 安排你协助 **{o.CustomerName}**（{o.OrderNo}），负责人 {o.Assignee?.Name}。\n\n{o.DeviceText} · {o.Symptom}",
            added.Select(e => e.Phone).ToList());
    }

    /// <summary>v1.4：主管安排的新协助人各收一条订阅消息</summary>
    private static void AddAssistantNotice(PushBatch b, WorkOrder o, Employee me, List<Employee> added) =>
        b.Add(AssistantAddedTitle, $"{me.Name}安排你协助，负责人{o.Assignee?.Name}", added);

    public async Task<OrderDetail> Assign(int id, AssignRequest r, CurrentUser user)
    {
        if (r.EngineerId == null) throw BizException.BadRequest("请选择工程师");
        // v1.3：进写锁，与转交的「确认接手 / 撤回 / 拒绝 / 再次发起」排队
        await using var tx = await WriteLock();
        var o = await Load(id);
        var eng = await _db.Employees.FirstOrDefaultAsync(e => e.Id == r.EngineerId && e.Role == Role.Engineer && e.Enabled)
                  ?? throw BizException.BadRequest("所选工程师不存在或已停用");
        var me = await _view.LoadEmployee(user.Id);
        var now = _clock.Now;
        var oldLeadId = o.AssigneeId;
        var oldName = o.Assignee?.Name ?? "";
        var assign = o.Status == OrderStatus.Pending;
        var to = OrderStateMachine.Apply(o.Status, assign ? OrderAction.Assign : OrderAction.Reassign);
        if (!assign)
        {
            if (o.AssigneeId == eng.Id) throw BizException.Conflict($"该工单已由{eng.Name}负责");
            // 原负责人今天在本单仍在现场计时，不允许改派
            await EnsureAssigneeNotOnSite(o, now, "原负责工程师正在现场计时，请先离场打卡后再改派");
        }
        // 协助人：先校验，全部通过后再修改
        var plan = r.AssistantIds == null ? null : await PlanAssistants(o, r.AssistantIds, eng.Id, now);

        // v1.3：改派让待确认的转交自动失效（失效记录写在改派记录之前；改派给转交的接手人也一样）
        var expired = assign ? null : await ExpirePendingTransfer(o, me, now, "主管已改派");

        o.Status = to;
        o.AssigneeId = eng.Id;
        o.Assignee = eng;
        o.ClaimedAt = now;
        AddLog(o, me, assign
            ? $"{me.Name} 指派给 {eng.Name} → {EnumText.Status(to)}"
            : $"{me.Name} 改派给 {eng.Name}" + (oldName.Length > 0 ? $"（原 {oldName}）" : ""), to, now);
        // 新负责人若当前是协助人：转正并从协助人中移除（不算移除，不写记录）
        var promoted = o.Assistants.FirstOrDefault(a => a.EngineerId == eng.Id);
        if (promoted != null)
        {
            o.Assistants.Remove(promoted);
            _db.OrderAssistants.Remove(promoted);
        }
        // v1.3 退出记录：被换掉的原负责人成为「已退出」（只读）；新负责人不再是「已退出」。
        // 原负责人若在这次改派里被加为协助人，下面的 ApplyAssistants 会把他的退出记录删掉
        if (!assign && oldLeadId != null && oldLeadId != eng.Id) AddExit(o, oldLeadId.Value, ExitVia.Reassign, now);
        RemoveExit(o, eng.Id);
        if (plan != null) ApplyAssistants(o, plan, me, now);
        await AutoCancelRequests(o, now, oldLeadId);
        await _db.SaveChangesAsync();
        await tx.CommitAsync();
        await _notifier.NotifyAsync("工单指派提醒",
            $"{me.Name} 将 **{o.CustomerName}**（{o.OrderNo}）指派给 {eng.Name}。\n\n{o.DeviceText} · {o.Symptom}", new[] { eng.Phone });
        if (plan != null) await NotifyNewAssistants(o, me, plan.ToAdd);
        // v1.4：新负责人、新协助人、（因改派失效的）转交发起人；同一个人只收排在前面的那一条
        await Push(o, me, now, b =>
        {
            b.Add("新工单指派给你", assign ? $"{me.Name}把工单指派给你，请及时处理" : $"{me.Name}把工单改派给你，请及时处理", eng);
            if (plan != null) AddAssistantNotice(b, o, me, plan.ToAdd);
            if (expired != null) b.Add("转交已失效", "主管已改派，转交自动失效", expired.From);
        });
        return await _view.BuildDetail(id, user);
    }

    /// <summary>主管调整协助人（最终全集）</summary>
    public async Task<OrderDetail> SetAssistants(int id, AssistantsRequest r, CurrentUser user)
    {
        EnsureRole(user, Role.Supervisor, "只有主管可以调整协助人");
        if (r.EngineerIds == null) throw BizException.BadRequest("请选择协助人");
        // v1.3 审查补充：进写锁，与「确认接手 / 改派」排队。否则主管把接手人加为协助人与对方确认接手同时到达时，
        // 这里按旧的负责人校验、接手那边按旧的协助人名单转正，结果同一个人既是负责人又是协助人
        await using var tx = await WriteLock();
        var o = await Load(id);
        if (!Doing.Contains(o.Status))
            throw BizException.Conflict($"工单当前为「{EnumText.Status(o.Status)}」，不能调整协助人");
        var me = await _view.LoadEmployee(user.Id);
        var now = _clock.Now;
        var plan = await PlanAssistants(o, r.EngineerIds, o.AssigneeId, now);
        var changed = plan.ToAdd.Count > 0 || plan.ToRemove.Count > 0;
        if (changed)
        {
            ApplyAssistants(o, plan, me, now);
            await AutoCancelRequests(o, now);
            await _db.SaveChangesAsync();
        }
        await tx.CommitAsync();
        if (changed)
        {
            await NotifyNewAssistants(o, me, plan.ToAdd);
            await Push(o, me, now, b => AddAssistantNotice(b, o, me, plan.ToAdd));
        }
        return await _view.BuildDetail(id, user);
    }

    private static void EnsureRole(CurrentUser user, Role role, string message)
    {
        if (user.Role != role) throw BizException.Forbidden(message);
    }

    public async Task<OrderDetail> Void(int id, ReasonRequest r, CurrentUser user)
    {
        // v1.3：进写锁，与转交的「确认接手」等排队
        await using var tx = await WriteLock();
        var o = await Load(id);
        var to = OrderStateMachine.Apply(o.Status, OrderAction.Void);
        var me = await _view.LoadEmployee(user.Id);
        var now = _clock.Now;
        var reason = Opt(r.Reason, "作废原因", 200);
        // v1.3：作废让待确认的转交自动失效（失效记录在作废记录之前，ToStatus 为作废前的状态）
        await ExpirePendingTransfer(o, me, now, "工单已作废");
        o.Status = to;
        o.VoidReason = reason;
        AddLog(o, me, $"{me.Name} 作废 → {EnumText.Status(to)}" + (reason == null ? "" : $"（{reason}）"), to, now);
        await AutoCancelRequests(o, now);
        await _db.SaveChangesAsync();
        await tx.CommitAsync();
        return await _view.BuildDetail(id, user);
    }

    /// <summary>负责工程师今天在本单有未离场的到场卡 → 40900</summary>
    private async Task EnsureAssigneeNotOnSite(WorkOrder o, DateTime now, string message)
    {
        if (o.AssigneeId == null) return;
        if ((await RunningPairs(o.Id, now)).Any(p => p.Arrive.EngineerId == o.AssigneeId))
            throw BizException.Conflict(message);
    }

    public async Task<OrderDetail> Reject(int id, ReasonRequest r, CurrentUser user)
    {
        var o = await Load(id);
        var to = OrderStateMachine.Apply(o.Status, OrderAction.Reject);
        var reason = Opt(r.Reason, "退回原因", 200);
        var me = await _view.LoadEmployee(user.Id);
        var now = _clock.Now;
        o.Status = to;
        o.SubmittedAt = null;
        AddLog(o, me, $"{me.Name} 退回 → {EnumText.Status(to)}" + (reason == null ? "" : $"（{reason}）"), to, now);
        await _db.SaveChangesAsync();
        if (o.Assignee != null)
            await _notifier.NotifyAsync("工单被退回", $"**{o.CustomerName}**（{o.OrderNo}）被退回处理中" + (reason == null ? "" : $"：{reason}"), new[] { o.Assignee.Phone });
        await Push(o, me, now, "完工被驳回，请重新处理", reason == null ? $"{me.Name}退回了完工资料" : $"退回原因：{reason}", o.Assignee);
        return await _view.BuildDetail(id, user);
    }

    public async Task<OrderDetail> Close(int id, CurrentUser user, string? note = null)
    {
        note = Opt(note, "备注", 200);
        var o = await Load(id);
        var to = OrderStateMachine.Apply(o.Status, OrderAction.Close);
        var now = _clock.Now;
        // 缺卡判断覆盖本单所有人的打卡（含协助人、已退出的人）
        var punches = await _db.Punches.Where(p => p.OrderId == id)
            .Select(p => new PunchInfo(p.Id, p.OrderId, p.EngineerId, p.Kind, p.Time, p.OutOfRange, p.IsSupplement)).ToListAsync();
        if (PunchCalculator.Issues(punches, now.Date).Contains(IssueType.MissingPunch))
            throw BizException.Conflict("请先补录缺卡");
        if (!o.PriceSet) throw BizException.Conflict("请先设置服务价格（保内填 0）");
        var me = await _view.LoadEmployee(user.Id);
        o.Status = to;
        o.ClosedAt = now;
        // 备注写在状态名后面的括号里，和「退回（原因）」同一种写法，时间线会把它单独显示出来
        AddLog(o, me, $"{me.Name} 确认闭环 → {EnumText.Status(to)}" + (note == null ? "" : $"（{note}）"), to, now);
        await AutoCancelRequests(o, now);
        await _db.SaveChangesAsync();
        // v1.4：告诉建单人（销售或工程师）工单已闭环；内容不含价格
        if (o.Creator != null && o.Creator.Role != Role.Supervisor)
            await Push(o, me, now, "工单已闭环", note == null ? $"{me.Name}已确认闭环" : $"{me.Name}已确认闭环：{note}", o.Creator, o.SalesId == o.CreatorId ? null : o.Sales);
        return await _view.BuildDetail(id, user);
    }

    // ---------- SAT 信息（v1.3）----------

    /// <summary>
    /// 修改「是否已完成 SAT」与对应时间（两项一起提交，整体覆盖）。任何角色都可调用，按 DeviceRules.SatEditDenied 判权：
    /// 主管、建单人、当前负责人可以改（已闭环也可以；作废后不可以；已退出的人不可以）。
    /// </summary>
    public async Task<OrderDetail> SetSat(int id, SatRequest r, CurrentUser user)
    {
        if (r.SatSigned == null) throw BizException.BadRequest("请选择是否已完成 SAT");
        var signed = r.SatSigned.Value;
        var date = DeviceRules.ParseSatDate(r.SatDate, signed);
        var o = await Load(id);
        OrderViewBuilder.EnsureCanView(o, user);
        var denied = DeviceRules.SatEditDenied(o, user);
        if (denied != null) throw denied;
        if (o.SatSigned == signed && o.SatDate == date) return await _view.BuildDetail(id, user);

        var me = await _view.LoadEmployee(user.Id);
        o.SatSigned = signed;
        o.SatDate = date;
        var label = DeviceRules.SatDateLabel(signed);
        AddLog(o, me, $"{me.Name} 修改 SAT 信息：{DeviceRules.SatText(signed)} SAT，" + (date.Length == 0 ? $"{label}未填" : $"{label} {date}"),
            o.Status, _clock.Now, LogKind.Info);
        await _db.SaveChangesAsync();
        return await _view.BuildDetail(id, user);
    }

    // ---------- 价格（v1.1）----------

    private const decimal MaxPrice = 100_000_000;

    /// <summary>主管定价 / 改价（0 = 保内免费）</summary>
    public async Task<OrderDetail> SetPrice(int id, PriceRequest r, CurrentUser user)
    {
        EnsureRole(user, Role.Supervisor, "只有主管可以定价");
        if (r.Price == null) throw BizException.BadRequest("请填写服务价格（保内填 0）");
        if (r.Price < 0) throw BizException.BadRequest("服务价格不能小于 0");
        if (r.Price > MaxPrice) throw BizException.BadRequest("服务价格过大");
        var price = Math.Round(r.Price.Value, 2, MidpointRounding.AwayFromZero);
        var o = await Load(id);
        if (o.Status == OrderStatus.Voided) throw BizException.Conflict("工单已作废，不能定价");
        var me = await _view.LoadEmployee(user.Id);
        var now = _clock.Now;
        if (!o.PriceSet)
            AddLog(o, me, $"{me.Name} 定价 {EnumText.Money(price)}", o.Status, now, LogKind.Price);
        else if (o.Price != price)
            AddLog(o, me, $"{me.Name} 改价 {EnumText.Money(o.Price)} → {EnumText.Money(price)}", o.Status, now, LogKind.Price);
        o.Price = price;
        o.PriceSet = true;
        o.PriceSetAt = now;
        await _db.SaveChangesAsync();
        return await _view.BuildDetail(id, user);
    }

    /// <summary>销售提交价格建议（v2.23 这张单的销售、销售主管；别的销售看不到这张单）</summary>
    public async Task<OrderDetail> SuggestPrice(int id, PriceSuggestRequest r, CurrentUser user)
    {
        EnsureRole(user, Role.Sales, "只有销售可以提交价格建议");
        if (r.Amount == null) throw BizException.BadRequest("请填写建议价格");
        if (r.Amount < 0) throw BizException.BadRequest("建议价格不能小于 0");
        if (r.Amount > MaxPrice) throw BizException.BadRequest("建议价格过大");
        var note = Opt(r.Note, "备注", 200);
        var amount = Math.Round(r.Amount.Value, 2, MidpointRounding.AwayFromZero);
        var o = await Load(id);
        OrderViewBuilder.EnsureCanView(o, user);
        if (o.Status is OrderStatus.Closed or OrderStatus.Voided)
            throw BizException.Conflict($"工单当前为「{EnumText.Status(o.Status)}」，不能提交价格建议");
        var me = await _view.LoadEmployee(user.Id);
        var now = _clock.Now;
        _db.PriceSuggestions.Add(new PriceSuggestion { OrderId = o.Id, SalesId = me.Id, Amount = amount, Note = note, CreatedAt = now });
        AddLog(o, me, $"{me.Name} 建议价格 {EnumText.Money(amount)}" + (note == null ? "" : $"（{note}）"), o.Status, now, LogKind.Price);
        await _db.SaveChangesAsync();
        // 正文不得出现金额（群里有工程师）
        await _notifier.NotifyAsync("价格建议",
            $"{me.Name} 对 **{o.CustomerName}**（{o.OrderNo}）提交了价格建议，请在工单详情中查看并定价。", await SupervisorPhones(o));
        return await _view.BuildDetail(id, user);
    }

    // ---------- v2.1 每日工作内容 ----------

    /// <summary>写 / 改今天的工作内容：本单的负责人或协助人，工单在待启动 / 处理中 / 暂停搁置</summary>
    public async Task<OrderDetail> SaveWorkLog(int id, WorkLogRequest r, CurrentUser user)
    {
        var content = WorkLogRules.Clean(r.Content) ?? throw BizException.BadRequest("请填写今天的工作内容");
        var o = await Load(id);
        if (o.AssigneeId != user.Id && !o.Assistants.Any(a => a.EngineerId == user.Id))
            throw BizException.Forbidden("只有本单的负责人或协助人可以填写工作内容");
        if (!Doing.Contains(o.Status))
            throw BizException.Conflict($"工单当前为「{EnumText.Status(o.Status)}」，不能填写工作内容");
        await WorkLogRules.Upsert(_db, id, user.Id, content, _clock.Now);
        await _db.SaveChangesAsync();
        return await _view.BuildDetail(id, user);
    }
}
