using Huotong.AfterSales.Api.Data;
using Huotong.AfterSales.Api.Domain;
using Huotong.AfterSales.Api.Dtos;
using Huotong.AfterSales.Api.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace Huotong.AfterSales.Api.Services;

public class HomeService
{
    private static readonly OrderStatus[] Doing = { OrderStatus.Accepted, OrderStatus.InProgress, OrderStatus.OnHold };

    private readonly AppDbContext _db;
    private readonly IClock _clock;
    private readonly OrderViewBuilder _view;
    private readonly HoursService _hours;
    private readonly OrderService _orders;

    public HomeService(AppDbContext db, IClock clock, OrderViewBuilder view, HoursService hours, OrderService orders)
    {
        _db = db;
        _clock = clock;
        _view = view;
        _hours = hours;
        _orders = orders;
    }

    public async Task<MeDto> Me(CurrentUser user)
    {
        var me = await _view.LoadEmployee(user.Id);
        var dto = new MeDto { User = _view.User(me) };
        // v2.21 总经理助理从电脑后台登录：这一次按管理员对待（电脑后台靠 user.isAdmin 放行）
        if (user.Admin && !me.IsAdmin) { dto.User.IsAdmin = true; dto.User.CanApprove = true; }
        if (me.IsAdmin || me.CanApprove)
            dto.PendingRegistrations = await _db.Registrations.CountAsync(r => r.Status == RegistrationStatus.Pending);
        dto.ChargeTodoCount = (await _orders.ChargeTodos(user)).Count;
        switch (me.Role)
        {
            case Role.Engineer:
                var (min, days) = await _hours.MonthSummary(me.Id);
                dto.MonthMinutes = min;
                dto.MonthTripDays = days;
                // 本人参与（负责人或协助人）的待启动 + 处理中 + 暂停搁置
                dto.ActiveOrderCount = await _db.Orders.CountAsync(o =>
                    (o.AssigneeId == me.Id || o.Assistants.Any(a => a.EngineerId == me.Id)) && Doing.Contains(o.Status));
                break;
            case Role.Sales:
                // v2.26 销售主管数全部工单，售后自己建、没分享给销售的也算
                dto.ActiveOrderCount = await _db.Orders.CountAsync(o => (o.SalesId == me.Id || user.SalesManager)
                    && o.Status != OrderStatus.Closed && o.Status != OrderStatus.Voided);
                break;
            case Role.Supervisor:
                dto.ActiveOrderCount = await _db.Orders.CountAsync(o => o.Status == OrderStatus.Pending || o.Status == OrderStatus.Submitted);
                break;
        }
        return dto;
    }

    /// <summary>
    /// v2.2 在职销售名单（销售总监也在内）。v2.27 只列一个分公司的销售：带了 orderId 就是那张工单所属分公司的
    /// （分享给销售、交给销售报价都只能找工单自己分公司的人）；没带就是当前登录人自己分公司的；总部的人没带 orderId 时看全部。
    /// </summary>
    public async Task<List<UserBrief>> Sales(CurrentUser user, int? orderId = null)
    {
        var q = _db.Employees.Include(e => e.AvatarFile).Where(e => e.Role == Role.Sales && e.Enabled);
        if (orderId != null)
        {
            var branchId = await _db.Orders.Where(o => o.Id == orderId).Select(o => new { o.BranchId }).FirstOrDefaultAsync()
                           ?? throw BizException.NotFound("工单不存在");
            q = q.OfBranch(branchId.BranchId);
        }
        else q = q.VisibleTo(user);
        return (await q.OrderBy(e => e.Id).ToListAsync()).Select(_view.Brief).ToList();
    }

    // ---------- v2.2 提醒设置 ----------

    private static NoticeSettingsDto NoticeDto(Employee me, bool enabled)
    {
        var muted = NoticeRules.Muted(me.MutedNotices);
        return new NoticeSettingsDto
        {
            Enabled = enabled,
            Items = NoticeRules.For(me).Select(c => new NoticeItemDto { Key = c.Key, Name = c.Name, Desc = c.Desc, On = !muted.Contains(c.Key) }).ToList()
        };
    }

    public async Task<NoticeSettingsDto> Notices(CurrentUser user, bool enabled) => NoticeDto(await _view.LoadEmployee(user.Id), enabled);

    /// <summary>v2.6 站内提醒：最近 50 条 + 未读数（withItems = false 时只要未读数）</summary>
    public async Task<InboxDto> Inbox(CurrentUser user, bool withItems = true)
    {
        var dto = new InboxDto { Unread = await _db.Inbox.CountAsync(x => x.EmployeeId == user.Id && x.ReadAt == null) };
        if (!withItems) return dto;
        var rows = await _db.Inbox.AsNoTracking().Where(x => x.EmployeeId == user.Id).OrderByDescending(x => x.Id).Take(50).ToListAsync();
        dto.Items = rows.Select(x => new InboxItemDto
        {
            Id = x.Id, OrderId = x.OrderId, Title = x.Title, Content = x.Content, OrderNo = x.OrderNo, Customer = x.Customer,
            CreatedAt = x.CreatedAt, Read = x.ReadAt != null
        }).ToList();
        return dto;
    }

    /// <summary>v2.6 把我的站内提醒全部标成已读</summary>
    public async Task<InboxDto> ReadInbox(CurrentUser user)
    {
        var now = _clock.Now;
        var rows = await _db.Inbox.Where(x => x.EmployeeId == user.Id && x.ReadAt == null).ToListAsync();
        foreach (var x in rows) x.ReadAt = now;
        if (rows.Count > 0) await _db.SaveChangesAsync();
        return new InboxDto { Unread = 0 };
    }

    public async Task<NoticeSettingsDto> SetNotice(CurrentUser user, NoticeToggleRequest r, bool enabled)
    {
        var me = await _db.Employees.FirstAsync(e => e.Id == user.Id);
        var key = (r.Key ?? "").Trim();
        if (r.On == null || NoticeRules.For(me).All(c => c.Key != key)) throw BizException.BadRequest("提醒类别不正确");
        me.MutedNotices = NoticeRules.Toggle(me.MutedNotices, key, r.On.Value);
        await _db.SaveChangesAsync();
        return NoticeDto(me, enabled);
    }

    public async Task<UserDto> SetAvatar(CurrentUser user, int fileId)
    {
        var me = await _db.Employees.FirstAsync(e => e.Id == user.Id);
        var file = await _db.Files.FirstOrDefaultAsync(f => f.Id == fileId) ?? throw BizException.BadRequest("头像文件不存在，请重新上传");
        if (file.UploaderId != user.Id) throw BizException.BadRequest("头像文件不是本人上传");
        if (!file.MimeType.StartsWith("image/")) throw BizException.BadRequest("头像必须是图片");
        // 已挂到工单的文件（附件、打卡照片、完工照片…）不能改作头像：否则类别被改成 Avatar，文件会从工单资料里消失
        if (file.OrderId != null) throw BizException.BadRequest("头像文件已用于工单，请重新上传");
        file.Category = FileCategory.Avatar;
        me.AvatarFileId = file.Id;
        await _db.SaveChangesAsync();
        return _view.User(await _view.LoadEmployee(user.Id));
    }

    public async Task<EngineerHomeDto> Engineer(CurrentUser user)
    {
        var me = await _view.LoadEmployee(user.Id);
        var today = await _hours.Today(me.Id);
        // 「我的」= 本人参与（负责人或协助人）
        var mine = await _view.Orders().Where(o => (o.AssigneeId == me.Id || o.Assistants.Any(a => a.EngineerId == me.Id))
                                                   && o.Status != OrderStatus.Voided && o.Status != OrderStatus.Pending).ToListAsync();
        var items = (await _view.BuildList(mine, user)).ToDictionary(i => i.Id);

        var inProgress = mine.Where(o => o.Status == OrderStatus.InProgress).Select(o => items[o.Id])
            .OrderByDescending(i => i.MyOnSiteSince != null)
            .ThenByDescending(i => i.OnSiteSince != null)
            .ThenByDescending(i => i.LastArriveTime ?? DateTime.MinValue)
            .ThenByDescending(i => i.ClaimedAt ?? i.CreatedAt).ToList();
        var accepted = PunchService.OrderAcceptedForNext(mine.Where(o => o.Status == OrderStatus.Accepted)).ToList();

        var dto = new EngineerHomeDto { User = _view.User(me), Today = today };
        if (inProgress.Count > 0)
        {
            dto.State = "working";
            dto.Current = inProgress[0];
        }
        else if (accepted.Count > 0)
        {
            dto.State = "next";
            var n = accepted[0];
            var next = await _view.BuildOne(new NextOrderDto(), n, user);
            next.Address = n.Address;
            next.ContactName = n.ContactName;
            next.ContactPhone = n.ContactPhone;
            next.Latitude = n.Latitude;
            next.Longitude = n.Longitude;
            dto.Next = next;
        }
        else dto.State = "idle";

        dto.Upcoming = accepted.Where(o => o.Id != dto.Next?.Id && o.Id != dto.Current?.Id).Select(o => items[o.Id]).ToList();

        var hall = await _orders.Hall("all", user);
        dto.Hall = new HallSummaryDto { Count = hall.Counts["all"], UrgentCount = hall.Counts["urgent"], Items = hall.Items.Take(2).ToList() };

        dto.RecentDone = mine.Where(o => o.Status is OrderStatus.Submitted or OrderStatus.Closed)
            .OrderByDescending(o => o.ClosedAt ?? o.SubmittedAt ?? o.CreatedAt).Take(2).Select(o => items[o.Id]).ToList();
        dto.OnHold = mine.Where(o => o.Status == OrderStatus.OnHold)
            .OrderByDescending(o => o.HoldAt ?? DateTime.MinValue).ThenByDescending(o => o.Id).Select(o => items[o.Id]).ToList();
        // v1.3：待我确认的转交（不在「我的」里；同时是本单协助人时两处都显示，不去重），按转交发起时间正序
        var toMe = await _view.Orders().Where(o => o.PendingTransferToId == me.Id).ToListAsync();
        dto.TransfersToMe = (await _view.BuildList(toMe, user)).Where(i => i.PendingTransfer != null)
            .OrderBy(i => i.PendingTransfer!.CreatedAt).ThenBy(i => i.PendingTransfer!.Id).ToList();
        dto.MonthMinutes = (await _hours.MonthSummary(me.Id)).Minutes;
        return dto;
    }

    private async Task<List<PunchInfo>> AllPunchesSince(DateTime since) =>
        await _db.Punches.Where(p => p.Time >= since)
            .Select(p => new PunchInfo(p.Id, p.OrderId, p.EngineerId, p.Kind, p.Time, p.OutOfRange, p.IsSupplement)).ToListAsync();

    /// <summary>今日现场：每位工程师今天的到场 / 离场（主管首页、总经理总览共用）</summary>
    private async Task<List<TimelineRowDto>> BuildTimeline(List<Employee> engineers, List<PunchPair> todayPairs, Dictionary<int, string> orderNames)
    {
        var rows = new List<TimelineRowDto>();
        var accepted = await _db.Orders.Where(o => o.Status == OrderStatus.Accepted && o.AssigneeId != null)
            .OrderByDescending(o => o.ClaimedAt).ToListAsync();
        foreach (var e in engineers)
        {
            var segs = todayPairs.Where(p => p.Arrive.EngineerId == e.Id).OrderBy(p => p.Arrive.Time).Select(p => new TimelineSegmentDto
            {
                Start = p.Arrive.Time, End = p.Leave?.Time, OrderId = p.Arrive.OrderId,
                CustomerName = orderNames.GetValueOrDefault(p.Arrive.OrderId) ?? ""
            }).ToList();
            var note = "";
            if (segs.Count == 0)
            {
                var a = accepted.FirstOrDefault(o => o.AssigneeId == e.Id);
                note = a != null ? $"已指派{a.CustomerName} · 待启动" : "今日无打卡";
            }
            rows.Add(new TimelineRowDto { Engineer = _view.Brief(e), Segments = segs, Note = note });
        }
        return rows;
    }

    private static string Ago(TimeSpan t) => t.TotalDays >= 1 ? $"{(int)t.TotalDays} 天" : $"{Math.Max(1, (int)t.TotalHours)} 小时";

    /// <summary>
    /// v2.18 总经理总览：只看不操作。
    /// 「要留意的」：紧急单发布超过 1 小时没人认领；待验收超过 2 天；收费确认在同一步停了超过 2 天。
    /// </summary>
    public async Task<BossHomeDto> Boss(CurrentUser user)
    {
        var me = await _view.LoadEmployee(user.Id);
        var now = _clock.Now;
        var today = now.Date;
        var engineers = await _db.Employees.Include(e => e.AvatarFile).VisibleTo(user).Where(e => e.Role == Role.Engineer && e.Enabled).OrderBy(e => e.Id).ToListAsync();
        var todayPairs = PunchCalculator.Pair(await AllPunchesSince(today)).Where(p => p.Date == today).ToList();
        var orders = await _db.Orders.AsNoTracking().Include(o => o.Creator).Include(o => o.Assignee)
            .Where(o => o.Status != OrderStatus.Voided).ToListAsync();
        var orderNames = orders.ToDictionary(o => o.Id, o => o.CustomerName);
        var open = orders.Where(o => o.Status != OrderStatus.Closed).ToList();
        var monthStart = new DateTime(now.Year, now.Month, 1);
        var month = orders.Where(o => o.CreatedAt >= monthStart).ToList();

        var dto = new BossHomeDto
        {
            User = _view.User(me), Now = now,
            OpenCount = open.Count, UrgentCount = open.Count(o => o.Urgency == Urgency.Urgent),
            OnSiteCount = todayPairs.Where(p => p.IsRunning(today)).Select(p => p.Arrive.EngineerId).Distinct().Count(),
            MonthCreated = month.Count, MonthCharge = month.Where(o => o.PriceSet && o.Price > 0).Sum(o => o.Price),
            Daily = Enumerable.Range(0, 14).Select(i => today.AddDays(i - 13)).Select(d => orders.Count(o => o.CreatedAt.Date == d)).ToList(),
            Timeline = await BuildTimeline(engineers, todayPairs, orderNames)
        };

        foreach (var o in open.Where(o => o.Status == OrderStatus.Pending && o.Urgency == Urgency.Urgent && now - o.CreatedAt > TimeSpan.FromHours(1)))
        {
            dto.Attention.Add(new BossAttentionDto
            {
                OrderId = o.Id, CustomerName = o.CustomerName, Urgent = true, Dot = "r", Time = o.CreatedAt,
                Line = string.Join(" · ", new[] { o.DeviceText, o.Creator != null ? "建单 " + o.Creator.Name : "" }.Where(x => !string.IsNullOrEmpty(x))),
                Text = $"发布 {Ago(now - o.CreatedAt)}还没人认领"
            });
        }
        foreach (var o in open.Where(o => o.Status == OrderStatus.Submitted && o.SubmittedAt != null && now - o.SubmittedAt.Value > TimeSpan.FromDays(2)))
        {
            dto.Attention.Add(new BossAttentionDto
            {
                OrderId = o.Id, CustomerName = o.CustomerName, Urgent = o.Urgency == Urgency.Urgent, Time = o.SubmittedAt,
                Line = string.Join(" · ", new[] { o.DeviceText, o.Assignee != null ? "负责人 " + o.Assignee.Name : "" }.Where(x => !string.IsNullOrEmpty(x))),
                Text = $"提交完工 {Ago(now - o.SubmittedAt!.Value)}了，还没验收"
            });
        }
        var openIds = open.Select(o => o.Id).ToHashSet();
        var charges = (await _db.OrderCharges.AsNoTracking().Where(c => c.Status == ChargeStatus.Quoting
                || c.Status == ChargeStatus.DirectorReview || c.Status == ChargeStatus.SupervisorConfirm).ToListAsync())
            .Where(c => openIds.Contains(c.OrderId)).GroupBy(c => c.OrderId).Select(g => g.OrderByDescending(c => c.Id).First());
        foreach (var c in charges)
        {
            var (who, since) = c.Status switch
            {
                ChargeStatus.Quoting => ("销售", c.CreatedAt),
                ChargeStatus.DirectorReview => ("销售总监", c.QuotedAt ?? c.CreatedAt),
                _ => ("售后主管", c.ReviewedAt ?? c.QuotedAt ?? c.CreatedAt)
            };
            if (now - since <= TimeSpan.FromDays(2)) continue;
            var o = open.First(x => x.Id == c.OrderId);
            dto.Attention.Add(new BossAttentionDto
            {
                OrderId = o.Id, CustomerName = o.CustomerName, Urgent = o.Urgency == Urgency.Urgent, Time = since,
                Line = "收费确认" + (c.Amount != null ? $" · ¥{c.Amount:0.##}" : ""),
                Text = $"在{who}那里停了 {Ago(now - since)}"
            });
        }
        dto.Attention = dto.Attention.OrderByDescending(a => a.Dot == "r").ThenBy(a => a.Time).Take(20).ToList();
        return dto;
    }

    public async Task<SupervisorHomeDto> Supervisor(CurrentUser user)
    {
        var me = await _view.LoadEmployee(user.Id);
        var now = _clock.Now;
        var today = now.Date;
        // v2.27 首页「今日现场」只列本分公司的工程师
        var engineers = await _db.Employees.Include(e => e.AvatarFile).VisibleTo(user).Where(e => e.Role == Role.Engineer && e.Enabled).OrderBy(e => e.Id).ToListAsync();
        var todayPunches = await AllPunchesSince(today);
        var todayPairs = PunchCalculator.Pair(todayPunches).Where(p => p.Date == today).ToList();
        var orderNames = await _db.Orders.Select(o => new { o.Id, o.CustomerName }).ToDictionaryAsync(o => o.Id, o => o.CustomerName);

        var dto = new SupervisorHomeDto { User = _view.User(me), Now = now };
        dto.PendingRegistrations = await _db.Registrations.CountAsync(r => r.Status == RegistrationStatus.Pending);
        dto.OnSiteCount = todayPairs.Where(p => p.IsRunning(today)).Select(p => p.Arrive.EngineerId).Distinct().Count();
        dto.Timeline = await BuildTimeline(engineers, todayPairs, orderNames);

        // 待办：固定顺序 HoldRequest → AssistantRequest → Unassigned → Submitted → PriceSuggestion → MissingPunch → DistanceAbnormal
        var pendingRequests = await _db.OrderRequests.Include(r => r.Order).Include(r => r.Requester).Include(r => r.TargetEngineer)
            .Where(r => r.Status == RequestStatus.Pending).OrderBy(r => r.CreatedAt).ThenBy(r => r.Id).ToListAsync();
        foreach (var r in pendingRequests.Where(r => r.Type == OrderRequestType.Hold))
        {
            dto.Todos.Add(new TodoDto
            {
                Type = "HoldRequest", OrderId = r.OrderId, RequestId = r.Id, Title = r.Order?.CustomerName ?? "",
                Urgent = r.Order?.Urgency == Urgency.Urgent,
                Subtitle = $"{r.Requester?.Name} 申请暂停 · {EnumText.HoldText(r.HoldReasonType, r.Note)}"
            });
        }
        foreach (var r in pendingRequests.Where(r => r.Type == OrderRequestType.AddAssistant))
        {
            dto.Todos.Add(new TodoDto
            {
                Type = "AssistantRequest", OrderId = r.OrderId, RequestId = r.Id, Title = r.Order?.CustomerName ?? "",
                Urgent = r.Order?.Urgency == Urgency.Urgent,
                Subtitle = $"{r.Requester?.Name} 申请添加协助人 {r.TargetEngineer?.Name}" + (string.IsNullOrEmpty(r.Note) ? "" : $"：{r.Note}")
            });
        }
        // v2.30 删除工单的申请
        foreach (var r in pendingRequests.Where(r => r.Type == OrderRequestType.DeleteOrder))
        {
            // 销售建的单归销售主管批，不出现在售后主管的待办里（管理员都看得到）
            if (!OrderDeleteRules.InCharge(user, await OrderDeleteRules.SalesLine(_db, r.Requester?.Role, r.Order?.BranchId))) continue;
            dto.Todos.Add(new TodoDto
            {
                Type = "DeleteRequest", OrderId = r.OrderId, RequestId = r.Id, Title = r.Order?.CustomerName ?? "",
                Urgent = r.Order?.Urgency == Urgency.Urgent,
                Subtitle = $"{r.Requester?.Name} 申请删除工单" + (string.IsNullOrEmpty(r.Note) ? "" : $"：{r.Note}")
            });
        }
        // v2.29 修改设备资料的申请
        foreach (var r in pendingRequests.Where(r => r.Type == OrderRequestType.EditDevice))
        {
            dto.Todos.Add(new TodoDto
            {
                Type = "DeviceEditRequest", OrderId = r.OrderId, RequestId = r.Id, Title = r.Order?.CustomerName ?? "",
                Urgent = r.Order?.Urgency == Urgency.Urgent,
                Subtitle = $"{r.Requester?.Name} 申请修改设备资料" + (string.IsNullOrEmpty(r.Note) ? "" : $"：{r.Note}")
            });
        }
        // v2.32 工程师自己提的补卡申请
        foreach (var r in pendingRequests.Where(r => r.Type == OrderRequestType.SupplementPunch))
        {
            var sp = SupplementPayload.Parse(r.Payload);
            dto.Todos.Add(new TodoDto
            {
                Type = "SupplementRequest", OrderId = r.OrderId, RequestId = r.Id, Title = r.Order?.CustomerName ?? "",
                Urgent = r.Order?.Urgency == Urgency.Urgent,
                Subtitle = $"{r.Requester?.Name} 申请补卡" + (sp == null ? "" : $" {TimeText.Md(sp.LeaveTime)} 离场 {TimeText.Hm(sp.LeaveTime)}")
                           + (string.IsNullOrEmpty(r.Note) ? "" : $"：{r.Note}")
            });
        }
        var pending = await _db.Orders.Where(o => o.Status == OrderStatus.Pending).ToListAsync();
        foreach (var o in OrderService.HallOrder(pending.Where(o => o.Urgency == Urgency.Urgent || (now - o.CreatedAt).TotalHours > 2)))
        {
            dto.Todos.Add(new TodoDto
            {
                Type = "Unassigned", OrderId = o.Id, Title = o.CustomerName, Urgent = o.Urgency == Urgency.Urgent,
                Subtitle = $"待认领 · 已发布 {TimeText.Ago(o.CreatedAt, now)}，暂无人认领"
            });
        }
        var submitted = await _db.Orders.Include(o => o.Assignee).Where(o => o.Status == OrderStatus.Submitted).OrderBy(o => o.SubmittedAt).ToListAsync();
        foreach (var o in submitted)
        {
            var when = o.SubmittedAt == null ? "" : o.SubmittedAt.Value.Date == today ? "今天" : TimeText.Md(o.SubmittedAt.Value);
            dto.Todos.Add(new TodoDto
            {
                Type = "Submitted", OrderId = o.Id, Title = o.CustomerName, Urgent = o.Urgency == Urgency.Urgent,
                Subtitle = $"{o.Assignee?.Name} {when}提交完工，资料已上传" + (o.PriceSet ? "" : "，尚未定价")
            });
        }
        foreach (var x in await PendingPriceSuggestions(_db))
        {
            dto.Todos.Add(new TodoDto
            {
                Type = "PriceSuggestion", OrderId = x.OrderId, Title = x.Order?.CustomerName ?? "", Urgent = x.Order?.Urgency == Urgency.Urgent,
                Subtitle = $"{x.Sales?.Name} 建议价格 {EnumText.Money(x.Amount)}" + (string.IsNullOrEmpty(x.Note) ? "" : $"（{x.Note}）")
            });
        }

        // v2.2 等售后主管确认的收费
        foreach (var x in await _orders.ChargeTodos(user))
        {
            dto.Todos.Add(new TodoDto { Type = "ChargeConfirm", OrderId = x.OrderId, Title = x.CustomerName, Urgent = x.Urgent, Subtitle = x.Text });
        }

        var active = await _db.Orders.Where(o => o.Status != OrderStatus.Voided).Select(o => o.Id).ToListAsync();
        var allPunches = await _db.Punches.Where(p => active.Contains(p.OrderId))
            .Select(p => new PunchInfo(p.Id, p.OrderId, p.EngineerId, p.Kind, p.Time, p.OutOfRange, p.IsSupplement)).ToListAsync();
        var names = engineers.ToDictionary(e => e.Id, e => e.Name);
        var allEmpNames = await _db.Employees.ToDictionaryAsync(e => e.Id, e => e.Name);
        // v2.32 已经有补卡申请在等审批的缺卡，在上面「申请」里处理，这里不再重复列一条
        var requested = OrderService.PendingSupplements(pendingRequests).Keys.ToHashSet();
        foreach (var p in PunchCalculator.Pair(allPunches).Where(p => p.IsMissing(today) && !requested.Contains(p.Arrive.Id)).OrderBy(p => p.Arrive.Time))
        {
            dto.Todos.Add(new TodoDto
            {
                Type = "MissingPunch", OrderId = p.Arrive.OrderId,
                Title = $"{allEmpNames.GetValueOrDefault(p.Arrive.EngineerId)} · 缺离场卡",
                Subtitle = $"{TimeText.Md(p.Arrive.Time)} {orderNames.GetValueOrDefault(p.Arrive.OrderId)}，当天未计工时"
            });
        }
        var since = today.AddDays(-2);
        var far = await _db.Punches.Where(p => p.OutOfRange && p.Time >= since && active.Contains(p.OrderId)).OrderByDescending(p => p.Time).ToListAsync();
        foreach (var p in far)
        {
            dto.Todos.Add(new TodoDto
            {
                Type = "DistanceAbnormal", OrderId = p.OrderId,
                Title = $"{allEmpNames.GetValueOrDefault(p.EngineerId)} · 打卡距离异常",
                Subtitle = $"{orderNames.GetValueOrDefault(p.OrderId)} {TimeText.Smart(p.Time, now)} {EnumText.Kind(p.Kind)}，距客户 {GeoUtil.DistanceText(p.DistanceMeters ?? 0)}"
            });
        }
        return dto;
    }

    /// <summary>
    /// 待主管处理的价格建议：每单最新一条建议且 pending（主管尚未在其后定价），工单未闭环未作废；按建议时间正序。
    /// 主管待办与概况 priceSuggestions 共用。
    /// </summary>
    public static async Task<List<PriceSuggestion>> PendingPriceSuggestions(AppDbContext db)
    {
        var all = await db.PriceSuggestions.Include(x => x.Order).Include(x => x.Sales)
            .Where(x => x.Order!.Status != OrderStatus.Closed && x.Order.Status != OrderStatus.Voided).ToListAsync();
        return all.GroupBy(x => x.OrderId)
            .Select(g => g.OrderByDescending(x => x.CreatedAt).ThenByDescending(x => x.Id).First())
            .Where(x => OrderViewBuilder.SuggestionPending(x.Order!.PriceSetAt, x.CreatedAt))
            .OrderBy(x => x.CreatedAt).ThenBy(x => x.Id).ToList();
    }

    /// <summary>
    /// 工程师名单和每人手上的活。v2.27 默认只列当前登录人自己分公司的；allBranches = true 时把别的分公司的也列出来
    /// （跨分公司指派 / 请协助时用），本分公司的排前面。每人手上有多少活按全公司算，不然别的分公司的人看起来都是「空闲」。
    /// </summary>
    public async Task<List<EngineerLoadDto>> Engineers(CurrentUser user, bool allBranches = false)
    {
        var now = _clock.Now;
        var today = now.Date;
        var people = _db.Employees.Include(e => e.AvatarFile).Where(e => e.Role == Role.Engineer && e.Enabled);
        if (!allBranches) people = people.VisibleTo(user);
        var engineers = (await people.OrderBy(e => e.Id).ToListAsync())
            .OrderBy(e => user.BranchId != null && e.BranchId != user.BranchId).ThenBy(e => e.BranchId).ThenBy(e => e.Id).ToList();
        var orders = await _db.OrdersAllBranches.Where(o => o.AssigneeId != null &&
            (o.Status == OrderStatus.Accepted || o.Status == OrderStatus.InProgress || o.Status == OrderStatus.OnHold || o.Status == OrderStatus.Submitted))
            .Select(o => new { o.AssigneeId, o.Status }).ToListAsync();
        var todayPunches = await _db.PunchesAllBranches.Where(p => p.Time >= today)
            .Select(p => new PunchInfo(p.Id, p.OrderId, p.EngineerId, p.Kind, p.Time, p.OutOfRange, p.IsSupplement)).ToListAsync();
        var pairs = PunchCalculator.Pair(todayPunches);
        var cities = await _db.OrdersAllBranches.Select(o => new { o.Id, o.City }).ToDictionaryAsync(o => o.Id, o => o.City);
        // 作为协助人参与的 待启动 / 处理中 / 暂停搁置 工单数
        var assisting = (await _db.AssistantsAllBranches.Where(a => a.Order!.Status == OrderStatus.Accepted
                || a.Order.Status == OrderStatus.InProgress || a.Order.Status == OrderStatus.OnHold)
            .Select(a => a.EngineerId).ToListAsync()).GroupBy(x => x).ToDictionary(g => g.Key, g => g.Count());

        return engineers.Select(e =>
        {
            var mine = orders.Where(o => o.AssigneeId == e.Id).ToList();
            var doing = mine.Count(o => o.Status is OrderStatus.InProgress or OrderStatus.OnHold);
            var acc = mine.Count(o => o.Status == OrderStatus.Accepted);
            var sub = mine.Count(o => o.Status == OrderStatus.Submitted);
            var lastArrive = todayPunches.Where(p => p.EngineerId == e.Id && p.Kind == PunchKind.Arrive).OrderByDescending(p => p.Time).FirstOrDefault();
            var assist = assisting.GetValueOrDefault(e.Id);
            return new EngineerLoadDto
            {
                User = _view.Brief(e), OtherBranch = user.BranchId != null && e.BranchId != user.BranchId, DoingCount = doing, AcceptedCount = acc, SubmittedCount = sub, AssistCount = assist,
                OnSiteNow = pairs.Any(p => p.Arrive.EngineerId == e.Id && p.IsRunning(today)),
                LoadText = LoadText(doing, acc, sub, lastArrive == null ? null : cities.GetValueOrDefault(lastArrive.OrderId) ?? "", assist)
            };
        }).ToList();
    }

    /// <summary>
    /// loadText（API.md §7）：无任何进行中 → 「今日空闲」；否则拼接各状态数量；
    /// 今天有到场 → 追加「 · 城市」；否则若无处理中 → 追加「 · 今日未出差」。
    /// </summary>
    public static string LoadText(int doing, int accepted, int submitted, string? todayArriveCity, int assisting = 0)
    {
        var parts = new List<string>();
        if (doing > 0) parts.Add($"处理中 {doing} 单");
        if (accepted > 0) parts.Add($"待启动 {accepted} 单");
        if (submitted > 0) parts.Add($"待验收 {submitted} 单");
        if (assisting > 0) parts.Add($"协助 {assisting} 单");
        var text = parts.Count == 0 ? "今日空闲" : string.Join("、", parts);
        if (todayArriveCity != null)
        {
            if (todayArriveCity.Length > 0) text += $" · {todayArriveCity}";
        }
        else if (doing == 0) text += " · 今日未出差";
        return text;
    }
}
