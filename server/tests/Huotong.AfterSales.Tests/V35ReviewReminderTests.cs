using Huotong.AfterSales.Api.Domain;
using Huotong.AfterSales.Api.Dtos;
using Huotong.AfterSales.Api.Infrastructure;
using Huotong.AfterSales.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace Huotong.AfterSales.Tests;

/// <summary>v2.31 等人处理的事满 3 天再提醒一次，之后每 3 天一次，走到下一环节就停</summary>
public sealed class V35ReviewReminderTests : V13TestBase
{
    private CurrentUser Sales => U("王敏");
    private CurrentUser Wang => U("王工");
    private const string Customer = "提醒测试客户";

    private async Task<int> Started()
    {
        var id = (await Orders.Create(NewOrder13(Customer, ServiceType.Remote, Dev("高压反应釜", "SN-1", "HTR-250")), Sales)).Id;
        await Orders.Claim(id, Wang);
        await Orders.Start(id, Wang);
        return id;
    }

    /// <summary>过 days 天后跑一轮，返回这张测试单收到的钉钉提醒</summary>
    private async Task<List<Notice>> After(double days)
    {
        Clock.Now = Clock.Now.AddDays(days);
        Db.ChangeTracker.Clear();
        Notifier.Sent.Clear();
        await Orders.RemindPending();
        return Notifier.Sent.Where(n => n.Text.Contains(Customer)).ToList();
    }

    [Fact]
    public async Task RequestIsRemindedEveryThreeDaysUntilDecided()
    {
        var id = await Started();
        var d = await Orders.EditDevices(id, new DeviceEditRequest { ProjectNo = "HT-9", Devices = new() { Dev("釜", "", "") }, Note = "改" }, Wang);
        Assert.Empty(await After(0));
        Assert.Empty(await After(2));
        var n = Assert.Single(await After(1));
        Assert.Equal("有申请待审批", n.Title);
        Assert.Contains("已等 3 天：王工申请修改设备资料", n.Text);
        Assert.Contains(Emp("赵主管").Phone, n.Mobiles);
        // 站内提醒也有一条
        Assert.Contains(await Db.Inbox.AsNoTracking().ToListAsync(), x => x.OrderId == id && x.EmployeeId == Sup.Id && x.Content.StartsWith("已等 3 天"));
        // 同一轮重复跑、没满下一个 3 天都不再发
        Assert.Empty(await After(0));
        Assert.Empty(await After(2));
        Assert.Contains("已等 6 天", Assert.Single(await After(1)).Text);
        Assert.Contains("已等 9 天", Assert.Single(await After(3)).Text);
        // 处理完就停，记账也清掉
        await Orders.RejectRequest(id, d.Requests.Single().Id, new ReplyRequest(), Sup);
        Assert.Empty(await After(30));
        Assert.False(await Db.ReviewReminders.AnyAsync(r => r.Key == "req:" + d.Requests.Single().Id));
    }

    [Fact]
    public async Task DeleteRequestRemindsTheRequestersOwnManager()
    {
        var sm = await Db.Employees.SingleAsync(e => e.Name == "孙磊");
        sm.Position = Position.SalesManager;
        await Db.SaveChangesAsync();
        var id = await Started();
        await Orders.DeleteOrder(id, new ReasonRequest { Reason = "建错了" }, Sales);
        var n = Assert.Single(await After(3));
        Assert.Equal(new[] { sm.Phone }, n.Mobiles);
        Assert.Contains("王敏申请删除工单", n.Text);
    }

    [Fact]
    public async Task ChargeRestartsTheClockAtEachStep()
    {
        var sm = await Db.Employees.SingleAsync(e => e.Name == "孙磊");
        sm.Position = Position.SalesManager;
        await Db.SaveChangesAsync();
        var manager = new CurrentUser(sm.Id, Role.Sales, SalesManager: true);
        var id = (await Orders.Create(NewOrder13(Customer, ServiceType.Remote, Dev("高压反应釜", "SN-1", "HTR-250")), Sales)).Id;
        await Orders.Claim(id, Wang);
        await Orders.DecideCharge(id, new ChargeDecideRequest { Charge = true, Reason = "过保" }, Wang);
        Assert.Equal(new[] { Emp("王敏").Phone }, Assert.Single(await After(3)).Mobiles);
        // 报价后换人处理，重新从 0 算
        await Orders.QuoteCharge(id, new ChargeQuoteRequest { Amount = 100 }, Sales);
        Assert.Empty(await After(2));
        var n = Assert.Single(await After(1));
        Assert.Equal("有收费待你审核", n.Title);
        Assert.Equal(new[] { sm.Phone }, n.Mobiles);
        Assert.DoesNotContain("100", n.Text.Replace(OrderRow(id).OrderNo, "")); // 提醒里不带金额
        // 退回给销售：从退回后第一次核对算起，不会马上又提醒
        await Orders.ReviewCharge(id, new ChargeReviewRequest { Approve = false, Note = "偏高" }, manager);
        Assert.Empty(await After(0));
        Assert.Equal("有收费待你报价", Assert.Single(await After(3)).Title);
        await Orders.QuoteCharge(id, new ChargeQuoteRequest { Amount = 90 }, Sales);
        await Orders.ReviewCharge(id, new ChargeReviewRequest { Approve = true, Paid = true }, manager);
        Assert.Equal("有收费待你确认", Assert.Single(await After(3)).Title);
        await Orders.ConfirmCharge(id, new ChargeConfirmRequest { Approve = true }, Sup);
        Assert.Empty(await After(10));
    }

    [Fact]
    public async Task SubmittedOrderIsRemindedAndDemoOrdersStayInsideDemoAccounts()
    {
        var id = await Started();
        await Orders.Complete(id, new CompleteRequest { FormVersion = 2, FaultCause = "参数错误", Solution = "重设参数", RunStatus = RunStatus.Normal, CustomerConfirm = "电话确认", WorkContent = "远程处理完成" }, Wang);
        Assert.Equal("工单待验收", Assert.Single(await After(3)).Title);

        // 换成测试工单：不发钉钉，正式主管也收不到站内提醒，只有测试主管收到
        Db.Employees.Add(new Employee { Name = "测试主管", Phone = "19911110001", Role = Role.Supervisor, Position = Position.Supervisor, Department = "售后部", Enabled = true, IsDemo = true });
        (await Db.Orders.SingleAsync(o => o.Id == id)).IsDemo = true;
        await Db.SaveChangesAsync();
        Db.Inbox.RemoveRange(Db.Inbox);
        await Db.SaveChangesAsync();
        Assert.Empty(await After(3));
        var to = await Db.Inbox.AsNoTracking().Where(x => x.OrderId == id).Select(x => x.EmployeeId).ToListAsync();
        Assert.Equal(new[] { Emp("测试主管").Id }, to);
        Assert.Null(Db.DemoView);
        // 删掉的单不再提醒
        (await Db.Orders.SingleAsync(o => o.Id == id)).DeletedAt = Clock.Now;
        await Db.SaveChangesAsync();
        await After(5);
        Assert.Single(await Db.Inbox.AsNoTracking().Where(x => x.OrderId == id).ToListAsync());
    }

    [Theory]
    [InlineData(8, false)] [InlineData(9, true)] [InlineData(19, true)] [InlineData(20, false)] [InlineData(2, false)]
    public void OnlySendsInDaytime(int hour, bool ok) => Assert.Equal(ok, ReviewReminderWorker.Daytime(new DateTime(2026, 12, 23, hour, 0, 0)));
}
