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

    /// <summary>谁提的归谁的主管批：销售 → 销售主管，售后 → 售后主管；管理员都可以</summary>
    [Fact]
    public async Task RequestGoesToTheRequestersOwnManager()
    {
        var sm = await Db.Employees.SingleAsync(e => e.Name == "孙磊");
        sm.Position = Position.SalesManager;
        await Db.SaveChangesAsync();
        Db.ChangeTracker.Clear();
        var manager = new CurrentUser(sm.Id, Role.Sales, SalesManager: true);
        var admin = Sup with { Admin = true };

        // 销售建的单：售后主管不能删也不能批，销售主管批
        var id = await NewBySales();
        await Orders.Claim(id, Wang);
        await Orders.Start(id, Wang);
        Notifier.Sent.Clear();
        var req = (await Orders.DeleteOrder(id, Why("建错了"), Sales)).Requests.Single();
        Assert.Contains(Notifier.Sent, n => n.Title == "删除工单申请" && n.Mobiles.SequenceEqual(new[] { sm.Phone }));
        var sd = await Orders.Detail(id, Sup);
        Assert.Null(sd.DeleteMode);
        Assert.True(sd.DeleteBySales);
        Assert.False(sd.Requests.Single().CanDecide);
        Assert.DoesNotContain((await Home.Supervisor(Sup)).Todos, t => t.Type == "DeleteRequest");
        Assert.Contains((await Home.Supervisor(admin)).Todos, t => t.Type == "DeleteRequest");
        await Fails(40300, "这张单是销售建的，由销售主管处理删除", () => Orders.ApproveRequest(id, req.Id, Sup));
        await Fails(40300, "这张单是销售建的，由销售主管处理删除", () => Orders.RejectRequest(id, req.Id, new ReplyRequest(), Sup));
        await Fails(40300, "这张单是销售建的，由销售主管处理删除", () => Orders.DeleteOrder(id, Why("x"), Sup));
        await Fails(40300, "只有主管可以审批申请", () => Orders.ApproveRequest(id, req.Id, Sales));
        Assert.Empty(await Orders.DeleteTodos(Sales));
        Assert.Equal(req.Id, Assert.Single(await Orders.DeleteTodos(manager)).RequestId);
        Assert.True((await Orders.Detail(id, manager)).Requests.Single().CanDecide);
        await Orders.RejectRequest(id, req.Id, new ReplyRequest { Reply = "先别删" }, manager);
        req = (await Orders.DeleteOrder(id, Why("真建错了"), Sales)).Requests.Single(r => r.Status == RequestStatus.Pending);
        Assert.True((await Orders.ApproveRequest(id, req.Id, manager)).Deleted);
        Assert.Empty(await Orders.DeleteTodos(manager));

        // 工程师建的单：销售主管不能批，售后主管批；销售主管也批不了别的申请
        var e = (await Orders.Create(NewOrder13("售后建的客户", ServiceType.Remote, Dev("高压反应釜", "SN-1", "HTR-250")), Wang)).Id;
        if (OrderRow(e).AssigneeId == null) await Orders.Claim(e, Wang);
        await Orders.Start(e, Wang);
        var r2 = (await Orders.DeleteOrder(e, Why("重复了"), Wang)).Requests.Single();
        Assert.False((await Orders.Detail(e, Sup)).DeleteBySales);
        Assert.Empty(await Orders.DeleteTodos(manager));
        await Fails(40300, "这张单由售后主管处理删除", () => Orders.ApproveRequest(e, r2.Id, manager));
        var hold = (await Orders.EditDevices(e, new DeviceEditRequest { ProjectNo = "HT-9", Devices = new() { Dev("釜", "", "") }, Note = "改" }, Wang))
            .Requests.Single(r => r.Type == OrderRequestType.EditDevice);
        await Fails(40300, "只有主管可以审批申请", () => Orders.ApproveRequest(e, hold.Id, manager));
        Assert.True((await Orders.ApproveRequest(e, r2.Id, Sup)).Deleted);

        // 管理员都可以；销售主管自己建的、走下去的，自己直接删
        var a = await NewBySales();
        Assert.Equal("direct", (await Orders.Detail(a, admin)).DeleteMode);
        Assert.Equal("direct", (await Orders.Detail(a, manager)).DeleteMode);
    }
}
