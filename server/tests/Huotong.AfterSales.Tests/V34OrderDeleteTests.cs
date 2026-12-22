using Huotong.AfterSales.Api.Domain;
using Huotong.AfterSales.Api.Dtos;
using Huotong.AfterSales.Api.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace Huotong.AfterSales.Tests;

/// <summary>v2.30 删除工单：没走下去的自己直接删；走下去的申请，主管同意才删；删了到处都看不到，但数据还在库里</summary>
public sealed class V34OrderDeleteTests : V13TestBase
{
    private CurrentUser Sales => U("王敏");
    private CurrentUser Wang => U("王工");
    private static ReasonRequest Why(string? s = null) => new() { Reason = s };

    private async Task<int> NewBySales(ServiceType t = ServiceType.Remote) =>
        (await Orders.Create(NewOrder13("要删除的客户", t, Dev("高压反应釜", "SN-1", "HTR-250")), Sales)).Id;

    private Task<WorkOrder> Raw(int id) => Db.Orders.IgnoreQueryFilters().AsNoTracking().SingleAsync(o => o.Id == id);

    [Fact]
    public async Task CreatorDeletesDirectlyBeforeWorkStarts()
    {
        var id = await NewBySales();
        Assert.Equal("direct", (await Orders.Detail(id, Sales)).DeleteMode);
        Assert.Null((await Orders.Detail(id, Wang)).DeleteMode);
        await Fails(40300, "只能删除自己建的工单", () => Orders.DeleteOrder(id, Why(), Wang));
        var no = (await Raw(id)).OrderNo;
        var before = await Db.StatusLogs.CountAsync();

        var d = await Orders.DeleteOrder(id, Why(), Sales);
        Assert.True(d.Deleted);
        Db.ChangeTracker.Clear();
        await Fails(40400, "工单不存在", () => Orders.Detail(id, Sales));
        await Fails(40400, "工单不存在", () => Orders.Detail(id, Sup));
        await Fails(40400, "工单不存在", () => Orders.DeleteOrder(id, Why(), Sales));
        Assert.False(await Db.Orders.AnyAsync(o => o.Id == id));
        Assert.False(await Db.StatusLogs.AnyAsync(l => l.OrderId == id));
        Assert.True(await Db.StatusLogs.CountAsync() < before);
        // 数据还在，单号不会被下一张单重复用
        var raw = await Raw(id);
        Assert.NotNull(raw.DeletedAt);
        Assert.Equal(Sales.Id, raw.DeletedById);
        Assert.NotEqual(no, (await Raw(await NewBySales())).OrderNo);

        // 已认领但还没开始：还能直接删，负责人收到通知
        var b = await NewBySales();
        await Orders.Claim(b, Wang);
        Notifier.Sent.Clear();
        Assert.True((await Orders.DeleteOrder(b, Why("建重复了"), Sales)).Deleted);
        Assert.Contains(Notifier.Sent, n => n.Title == "工单已删除" && n.Text.Contains("建重复了"));
    }

    [Fact]
    public async Task StartedOrderNeedsSupervisorApproval()
    {
        var id = await NewBySales();
        await Orders.Claim(id, Wang);
        await Orders.Start(id, Wang);
        Assert.Equal("request", (await Orders.Detail(id, Sales)).DeleteMode);
        await Fails(40000, "请填写删除原因", () => Orders.DeleteOrder(id, Why(), Sales));
        var d = await Orders.DeleteOrder(id, Why("建错客户了"), Sales);
        Assert.False(d.Deleted);
        Assert.True(d.HasPendingDelete);
        var req = Assert.Single(d.Requests);
        Assert.Equal("删除工单：建错客户了", req.Text);
        await Fails(40900, "这张单已经有一条删除申请在等审批", () => Orders.DeleteOrder(id, Why("再来"), Sales));
        Assert.Contains((await Home.Supervisor(Sup)).Todos, t => t.Type == "DeleteRequest" && t.RequestId == req.Id);

        d = await Orders.RejectRequest(id, req.Id, new ReplyRequest { Reply = "单子没错" }, Sup);
        Assert.False(d.HasPendingDelete);
        Assert.True(await Db.Orders.AnyAsync(o => o.Id == id));

        d = await Orders.DeleteOrder(id, Why("真的建错了"), Sales);
        d = await Orders.CancelRequest(id, d.Requests.Single(r => r.Status == RequestStatus.Pending).Id, Sales);
        d = await Orders.DeleteOrder(id, Why("真的建错了"), Sales);
        var last = d.Requests.Single(r => r.Status == RequestStatus.Pending).Id;
        await Assert.ThrowsAsync<BizException>(() => Orders.ApproveRequest(id, last, Sales));
        d = await Orders.ApproveRequest(id, last, Sup);
        Assert.True(d.Deleted);
        Db.ChangeTracker.Clear();
        await Fails(40400, "工单不存在", () => Orders.Detail(id, Wang));
        Assert.DoesNotContain((await Home.Supervisor(Sup)).Todos, t => t.OrderId == id);
        Assert.Equal(Sup.Id, (await Raw(id)).DeletedById);
        Assert.Equal("真的建错了", (await Raw(id)).DeleteReason);
    }

    [Fact]
    public async Task SupervisorDeletesDirectlyButNotClosedOrWhileOnSite()
    {
        var id = await NewBySales(ServiceType.Onsite);
        await Orders.Claim(id, Wang);
        await Arrive(Wang, id);
        await Fails(40000, "请填写删除原因", () => Orders.DeleteOrder(id, Why(), Sup));
        await Fails(40900, "还有人在现场计时，请先离场打卡后再删除", () => Orders.DeleteOrder(id, Why("x"), Sup));
        await Leave(Wang, id);
        Assert.True((await Orders.DeleteOrder(id, Why("测试单"), Sup)).Deleted);

        // 闭环的谁都不能删，没批的申请自动撤销
        var c = await NewBySales();
        await Orders.Claim(c, Wang);
        await Orders.Start(c, Wang);
        await Orders.DeleteOrder(c, Why("想删"), Sales);
        await Orders.Complete(c, new CompleteRequest { FormVersion = 2, FaultCause = "参数错误", Solution = "重设参数", RunStatus = RunStatus.Normal, CustomerConfirm = "电话确认", WorkContent = "远程处理完成" }, Wang);
        await Orders.SetPrice(c, new PriceRequest { Price = 0 }, Sup);
        var d = await Orders.Close(c, Sup);
        Assert.Null(d.DeleteMode);
        Assert.False(d.HasPendingDelete);
        await Fails(40900, "工单已闭环，不能删除", () => Orders.DeleteOrder(c, Why("x"), Sup));

        // 作废的、没走下去的，建单人可以直接删
        var v = await NewBySales();
        await Orders.Void(v, Why("x"), Sup);
        Assert.True((await Orders.DeleteOrder(v, Why(), Sales)).Deleted);
    }
}
