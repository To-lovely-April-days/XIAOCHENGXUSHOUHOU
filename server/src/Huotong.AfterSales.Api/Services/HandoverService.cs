using Huotong.AfterSales.Api.Data;
using Huotong.AfterSales.Api.Domain;
using Huotong.AfterSales.Api.Dtos;
using Huotong.AfterSales.Api.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace Huotong.AfterSales.Api.Services;

/// <summary>
/// v2.23 销售转接：销售离职 / 换岗时，把他名下的工单、客户、等他报价的收费交给另一位销售。
/// 改的是「归哪位销售」，建单人不动（历史记录里还是原来的人）；每张工单的动态里会留一条「转接」。
/// 转了就是转了，没有一键撤回（要退回去就反过来再转一次）。
/// </summary>
public class HandoverService
{
    private readonly AppDbContext _db;
    private readonly OrderViewBuilder _view;
    private readonly IClock _clock;

    public HandoverService(AppDbContext db, OrderViewBuilder view, IClock clock)
    {
        _db = db;
        _view = view;
        _clock = clock;
    }

    private static bool Open(OrderStatus s) => s != OrderStatus.Closed && s != OrderStatus.Voided;

    private async Task<SalesOwnDto> Own(Employee e)
    {
        var statuses = await _db.Orders.Where(o => o.SalesId == e.Id).Select(o => o.Status).ToListAsync();
        return new SalesOwnDto
        {
            Sales = _view.Brief(e),
            OpenOrders = statuses.Count(Open),
            ClosedOrders = statuses.Count(s => !Open(s)),
            Customers = await _db.Customers.CountAsync(c => c.OwnerId == e.Id),
            Charges = await _db.OrderCharges.CountAsync(c => c.SalesId == e.Id && c.Status == ChargeStatus.Quoting)
        };
    }

    private async Task<Employee> LoadFrom(int id) =>
        await _db.Employees.Include(e => e.AvatarFile).FirstOrDefaultAsync(e => e.Id == id) ?? throw BizException.NotFound("员工不存在");

    /// <summary>转接页要的：这位名下有多少、能交给谁</summary>
    public async Task<SalesHandoverInfoDto> Info(int fromId)
    {
        var from = await LoadFrom(fromId);
        var others = await _db.Employees.Include(e => e.AvatarFile)
            .Where(e => e.Role == Role.Sales && e.Enabled && e.Id != fromId).OrderBy(e => e.Id).ToListAsync();
        var dto = new SalesHandoverInfoDto { From = await Own(from) };
        foreach (var e in others) dto.Candidates.Add(await Own(e));
        return dto;
    }

    public async Task<SalesHandoverResultDto> Handover(int fromId, SalesHandoverRequest r, CurrentUser user)
    {
        if (r.ToId == null) throw BizException.BadRequest("请选择转接给哪位销售");
        if (r.ToId == fromId) throw BizException.BadRequest("不能转接给本人");
        if (r.Disable && fromId == user.Id) throw BizException.Forbidden("不能停用自己的账号");
        if (!r.OpenOrders && !r.ClosedOrders && !r.Customers && !r.Charges && !r.Disable) throw BizException.BadRequest("请至少选择一项要转接的内容");

        await using var tx = await _db.Database.BeginTransactionAsync();
        var from = await LoadFrom(fromId);
        var to = await _db.Employees.FirstOrDefaultAsync(e => e.Id == r.ToId && e.Role == Role.Sales && e.Enabled)
                 ?? throw BizException.BadRequest("接手的销售不存在或已停用");
        if (r.Disable && (from.IsAdmin || from.DisplayPosition is Position.GeneralManager or Position.Assistant))
            throw BizException.Forbidden("这个账号要到电脑后台才能停用");
        var actor = await _view.LoadEmployee(user.Id);
        var now = _clock.Now;
        var result = new SalesHandoverResultDto { FromName = from.Name, ToName = to.Name, Time = now };

        if (r.OpenOrders || r.ClosedOrders)
        {
            var orders = await _db.Orders.Where(o => o.SalesId == fromId).OrderByDescending(o => o.CreatedAt).ToListAsync();
            orders = orders.Where(o => Open(o.Status) ? r.OpenOrders : r.ClosedOrders).ToList();
            foreach (var o in orders)
            {
                o.SalesId = to.Id;
                _db.StatusLogs.Add(new StatusLog
                {
                    OrderId = o.Id, ActorId = actor.Id, Text = $"销售由 {from.Name} 转接给 {to.Name}（{actor.Name} 操作）",
                    ToStatus = o.Status, Time = now, Kind = LogKind.Info
                });
            }
            result.Orders = orders.Count;
            // 接手的人收一条站内提醒（挂在最新的那张单上，点进去能看到）
            var first = orders.FirstOrDefault(o => Open(o.Status)) ?? orders.FirstOrDefault();
            if (first != null && to.Id != actor.Id)
                _db.Inbox.Add(new InboxItem
                {
                    EmployeeId = to.Id, OrderId = first.Id, Title = "工单转接给你",
                    Content = $"{from.Name} 名下的 {orders.Count} 张工单已转接给你，由你继续跟进",
                    OrderNo = first.OrderNo, Customer = first.CustomerName, CreatedAt = now
                });
        }

        if (r.Charges)
        {
            var charges = await _db.OrderCharges.Where(c => c.SalesId == fromId && c.Status == ChargeStatus.Quoting).ToListAsync();
            foreach (var c in charges) c.SalesId = to.Id;
            result.Charges = charges.Count;
        }

        if (r.Customers)
        {
            // 对方已经有同名客户的不重复转（客户是每位销售各一份，同名的留在原来的人名下）
            var mine = await _db.Customers.Where(c => c.OwnerId == fromId).ToListAsync();
            var has = (await _db.Customers.Where(c => c.OwnerId == to.Id).Select(c => c.Name).ToListAsync()).ToHashSet();
            foreach (var c in mine.Where(c => !has.Contains(c.Name)))
            {
                c.OwnerId = to.Id;
                result.Customers++;
            }
        }

        if (r.Disable && from.Enabled)
        {
            from.Enabled = false;
            from.TokenVersion++; // 旧登录令牌失效
            result.Disabled = true;
        }

        await _db.SaveChangesAsync();
        await tx.CommitAsync();
        return result;
    }
}
