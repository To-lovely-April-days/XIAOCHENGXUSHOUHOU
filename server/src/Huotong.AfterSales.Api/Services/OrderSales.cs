using Huotong.AfterSales.Api.Domain;
using Huotong.AfterSales.Api.Dtos;
using Huotong.AfterSales.Api.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace Huotong.AfterSales.Api.Services;

/// <summary>v2.23 把售后建的工单分享给一位销售（换一位 / 取消分享也走这里）</summary>
public partial class OrderService
{
    public async Task<OrderDetail> ShareSales(int id, ShareSalesRequest r, CurrentUser user)
    {
        await using var tx = await WriteLock();
        var o = await Load(id);
        if (o.Status == OrderStatus.Voided) throw BizException.Conflict("工单已作废");
        if (o.Creator?.Role == Role.Sales) throw BizException.BadRequest("销售自己提的工单不用分享");
        if (!OrderViewBuilder.CanShareSales(o, user)) throw BizException.Forbidden("只有建单人、负责工程师或主管可以分享给销售");
        var me = await _view.LoadEmployee(user.Id);
        var now = _clock.Now;
        var old = o.Sales;

        Employee? to = null;
        if (r.SalesId != null)
        {
            to = await _db.Employees.FirstOrDefaultAsync(e => e.Id == r.SalesId && e.Role == Role.Sales && e.Enabled)
                 ?? throw BizException.BadRequest("所选销售不存在或已停用");
            if (to.BranchId != o.BranchId) throw BizException.BadRequest("只能分享给这张工单所属分公司的销售");
            if (to.Id == o.SalesId) throw BizException.Conflict($"已经分享给 {to.Name} 了");
        }
        else if (o.SalesId == null) throw BizException.Conflict("这张工单还没有分享给销售");

        // 已经有等这位销售报价 / 销售定过价的收费时，不让随便换人，免得报价的人和看单的人对不上
        if (old != null && await _db.OrderCharges.AnyAsync(c => c.OrderId == o.Id && c.SalesId == old.Id && c.Status == ChargeStatus.Quoting))
            throw BizException.Conflict($"{old.Name} 还有一笔收费在等报价，先处理完再换人");

        o.SalesId = to?.Id;
        o.Sales = to;
        o.SalesSharedById = to == null ? null : me.Id;
        o.SalesSharedAt = to == null ? null : now;
        var text = to == null ? $"{me.Name} 取消了给销售 {old!.Name} 的分享"
            : old == null ? $"{me.Name} 把工单分享给销售 {to.Name}"
            : $"{me.Name} 把分享的销售由 {old.Name} 换成 {to.Name}";
        AddLog(o, me, text, o.Status, now, LogKind.Info);
        await _db.SaveChangesAsync();
        await tx.CommitAsync();

        if (to != null) await Push(o, me, now, SharedTitle, $"{me.Name}把这张工单分享给你", to);
        if (old != null) await Push(o, me, now, "工单不再分享给你", $"{me.Name}取消了这张工单的分享", old);
        return await _view.BuildDetail(id, user);
    }
}
