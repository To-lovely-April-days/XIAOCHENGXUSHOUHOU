using Huotong.AfterSales.Api.Data;
using Huotong.AfterSales.Api.Domain;
using Huotong.AfterSales.Api.Dtos;
using Huotong.AfterSales.Api.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace Huotong.AfterSales.Api.Services;

/// <summary>
/// v2.30 删除工单：建单人在还没开始处理时直接删；开始处理后要申请，售后主管同意才删。
/// 删除是打标记（DeletedAt），数据还在库里，全局过滤让所有页面、统计、导出都看不到它。
/// </summary>
public static class OrderDeleteRules
{
    public enum Mode { None, Direct, Request }

    /// <summary>「走下去了」：开始处理过，或者已经有打卡 / 工作内容 / 收费 / 返厂记录（只看状态不够：升级服务方式后会回到待启动）</summary>
    public static async Task<bool> Progressed(AppDbContext db, WorkOrder o) =>
        o.Status is not (OrderStatus.Pending or OrderStatus.Accepted or OrderStatus.Voided) || o.StartedAt != null
        || await db.Punches.AnyAsync(x => x.OrderId == o.Id)
        || await db.WorkLogs.AnyAsync(x => x.OrderId == o.Id)
        || await db.OrderCharges.AnyAsync(x => x.OrderId == o.Id)
        || await db.FactoryRecords.AnyAsync(x => x.OrderId == o.Id);

    /// <summary>
    /// 这张单的删除归不归销售主管管：销售建的归销售主管，其他人建的归售后主管。
    /// 分公司没有在职的销售主管时不能卡死，交给售后主管（和收费审核同一个做法）。
    /// </summary>
    public static async Task<bool> SalesLine(AppDbContext db, Role? creatorRole, int? branchId) =>
        creatorRole == Role.Sales
        && await db.Employees.OfBranch(branchId).AnyAsync(e => e.Role == Role.Sales && e.Enabled && e.Position == Position.SalesManager);

    /// <summary>能不能批这张单的删除申请（也就能直接删）：对应的主管；管理员都可以</summary>
    public static bool InCharge(CurrentUser user, bool salesLine) =>
        user.Role == Role.Supervisor && user.Admin || (salesLine ? user.SalesManager : user.Role == Role.Supervisor);

    public static BizException NotInCharge(bool salesLine) =>
        BizException.Forbidden(salesLine ? "这张单是销售建的，由销售主管处理删除" : "这张单由售后主管处理删除");

    public static (Mode Mode, BizException? Denied) ModeOf(WorkOrder o, CurrentUser user, bool progressed, bool salesLine)
    {
        if (o.Status == OrderStatus.Closed) return (Mode.None, BizException.Conflict("工单已闭环，不能删除"));
        if (InCharge(user, salesLine)) return (Mode.Direct, null);
        if (user.Role is Role.Boss or Role.Assistant || o.CreatorId != user.Id)
            return (Mode.None, user.Role == Role.Supervisor || user.SalesManager ? NotInCharge(salesLine) : BizException.Forbidden("只能删除自己建的工单"));
        return (progressed ? Mode.Request : Mode.Direct, null);
    }
}

public partial class OrderService
{
    /// <summary>删除 / 申请删除。返回删除前（或提交申请后）的详情，真的删了时 Deleted = true</summary>
    public async Task<OrderDetail> DeleteOrder(int id, ReasonRequest r, CurrentUser user)
    {
        await using var tx = await WriteLock();
        var o = await Load(id);
        OrderViewBuilder.EnsureCanView(o, user);
        await _db.EnsureCanModifyOrder(id);
        var progressed = await OrderDeleteRules.Progressed(_db, o);
        var salesLine = await OrderDeleteRules.SalesLine(_db, o.Creator?.Role, o.BranchId);
        var (mode, denied) = OrderDeleteRules.ModeOf(o, user, progressed, salesLine);
        if (denied != null) throw denied;
        var me = await _view.LoadEmployee(user.Id);
        var now = _clock.Now;
        // 已经走下去的单，不管直接删还是申请都要说明原因
        var reason = progressed ? Req(r.Reason, "删除原因", 200) : Opt(r.Reason, "删除原因", 200);

        if (mode == OrderDeleteRules.Mode.Direct)
        {
            await EnsureNobodyOnSiteForDelete(o, now);
            return await FinishDelete(o, me, now, reason, $"{me.Name} 删除工单" + (reason == null ? "" : $"（{reason}）"), tx, user);
        }

        if (await _db.OrderRequests.AnyAsync(x => x.OrderId == id && x.Type == OrderRequestType.DeleteOrder && x.Status == RequestStatus.Pending))
            throw BizException.Conflict("这张单已经有一条删除申请在等审批");
        _db.OrderRequests.Add(new OrderRequest
        {
            OrderId = o.Id, Type = OrderRequestType.DeleteOrder, Status = RequestStatus.Pending, RequesterId = me.Id, CreatedAt = now, Note = reason
        });
        AddLog(o, me, $"{me.Name} 申请删除工单（{reason}）", o.Status, now, LogKind.Info);
        await _db.SaveChangesAsync();
        await tx.CommitAsync();
        await _notifier.NotifyAsync("删除工单申请",
            $"{me.Name} 申请删除 **{o.CustomerName}**（{o.OrderNo}）。原因：{reason}，请审批。",
            salesLine ? (await SalesDirectors(o)).Select(e => e.Phone).ToList() : await SupervisorPhones(o));
        var content = Cut($"{me.Name}申请删除工单：{reason}", 60);
        if (salesLine) await Push(o, me, now, "有申请待审批", content, (await SalesDirectors(o)).ToArray());
        else await PushSupervisors(o, me, now, "有申请待审批", content);
        return await _view.BuildDetail(id, user);
    }

    /// <summary>审批人身份：删除申请由申请人对应的主管批（销售 → 销售主管，售后 → 售后主管）；其他申请都是售后主管批</summary>
    private async Task EnsureCanDecide(WorkOrder o, OrderRequest req, CurrentUser user)
    {
        if (req.Type != OrderRequestType.DeleteOrder) { EnsureRole(user, Role.Supervisor, "只有主管可以审批申请"); return; }
        OrderViewBuilder.EnsureCanView(o, user);
        await _db.EnsureCanModifyOrder(o.Id);
        var salesLine = await OrderDeleteRules.SalesLine(_db, o.Creator?.Role, o.BranchId);
        if (!OrderDeleteRules.InCharge(user, salesLine)) throw OrderDeleteRules.NotInCharge(salesLine);
    }

    /// <summary>等销售主管审批的删除申请（销售首页用；其他人恒为空，售后主管的在主管首页待办里）</summary>
    public async Task<List<TodoDto>> DeleteTodos(CurrentUser user)
    {
        if (!user.SalesManager) return new();
        var rows = await _db.OrderRequests.AsNoTracking().Include(r => r.Order).ThenInclude(o => o!.Creator).Include(r => r.Requester)
            .Where(r => r.Type == OrderRequestType.DeleteOrder && r.Status == RequestStatus.Pending && r.Order!.Creator!.Role == Role.Sales
                        && (user.BranchId == null || r.Order.BranchId == user.BranchId))
            .OrderBy(r => r.CreatedAt).ThenBy(r => r.Id).ToListAsync();
        return rows.Select(r => new TodoDto
        {
            Type = "DeleteRequest", OrderId = r.OrderId, RequestId = r.Id, Title = r.Order!.CustomerName,
            Urgent = r.Order.Urgency == Urgency.Urgent, Subtitle = $"{r.Requester?.Name} 申请删除工单：{r.Note}"
        }).ToList();
    }

    private async Task<OrderDetail> ApproveDelete(WorkOrder o, OrderRequest req, Employee me, DateTime now,
        Microsoft.EntityFrameworkCore.Storage.IDbContextTransaction tx, CurrentUser user)
    {
        if (o.Status == OrderStatus.Closed) throw BizException.Conflict("工单已闭环，不能删除");
        await EnsureNobodyOnSiteForDelete(o, now);
        Decide(req, RequestStatus.Approved, me, now, null);
        return await FinishDelete(o, me, now, req.Note, $"{me.Name} 同意删除工单（{req.Note}）", tx, user);
    }

    private async Task EnsureNobodyOnSiteForDelete(WorkOrder o, DateTime now)
    {
        if ((await RunningPairs(o.Id, now)).Count > 0) throw BizException.Conflict("还有人在现场计时，请先离场打卡后再删除");
    }

    private async Task<OrderDetail> FinishDelete(WorkOrder o, Employee me, DateTime now, string? reason, string log,
        Microsoft.EntityFrameworkCore.Storage.IDbContextTransaction tx, CurrentUser user)
    {
        await ExpirePendingTransfer(o, me, now, "工单已删除");
        foreach (var x in await _db.OrderRequests.Where(x => x.OrderId == o.Id).ToListAsync())
            if (x.Status == RequestStatus.Pending) Decide(x, RequestStatus.Cancelled, null, now, "工单已删除");
        AddLog(o, me, log, o.Status, now, LogKind.Info);
        await _db.SaveChangesAsync();
        // 打上标记以后就查不到了，所以先把要返回的详情拼好
        var detail = await _view.BuildDetail(o.Id, user);
        detail.Deleted = true;
        o.DeletedAt = now;
        o.DeletedById = me.Id;
        o.DeleteReason = reason;
        await _db.SaveChangesAsync();
        await tx.CommitAsync();
        var people = new List<Employee?> { o.Creator, o.Sales, o.Assignee };
        people.AddRange(o.Assistants.Select(a => a.Engineer));
        var to = people.Where(e => e != null && e.Id != me.Id).DistinctBy(e => e!.Id).ToArray();
        if (to.Length > 0)
        {
            var tail = reason == null ? "" : $"：{reason}";
            await _notifier.NotifyAsync("工单已删除", $"**{o.CustomerName}**（{o.OrderNo}）已被 {me.Name} 删除{tail}", to.Select(e => e!.Phone).ToList());
            await Push(o, me, now, "工单已删除", Cut($"{me.Name}删除了这张工单{tail}", 60), to);
        }
        return detail;
    }
}
