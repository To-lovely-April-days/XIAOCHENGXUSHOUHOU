using Huotong.AfterSales.Api.Domain;
using Huotong.AfterSales.Api.Dtos;
using Huotong.AfterSales.Api.Infrastructure;
using Huotong.AfterSales.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace Huotong.AfterSales.Tests;

/// <summary>v2.18 总经理账号：全公司的工单、客户、统计都能看，只看不操作；总览里「要留意的」按规则算</summary>
public sealed class V28BossTests : V12TestBase
{
    private readonly CustomerService Customers;
    private readonly StatsService Stats;

    public V28BossTests()
    {
        Customers = new CustomerService(Db, Clock, View);
        Stats = new StatsService(Db, Clock, View, Hours);
    }

    private async Task<CurrentUser> NewBoss()
    {
        var dto = await Admin.CreateEmployee(new EmployeeCreateRequest
        {
            Name = "霍总", Phone = "13900009999", Position = Position.GeneralManager, Department = "总经办", IsAdmin = true, CanApprove = true
        });
        return new CurrentUser(dto.Id, Role.Boss);
    }

    [Fact]
    public async Task GeneralManagerIsABossWithoutAdminRights()
    {
        var boss = await NewBoss();
        var e = await Db.Employees.AsNoTracking().SingleAsync(x => x.Id == boss.Id);
        Assert.Equal((Role.Boss, Position.GeneralManager, false, false), (e.Role, e.Position, e.IsAdmin, e.CanApprove));
        Assert.Equal("总经理", Positions.Name(e.DisplayPosition));
        Assert.Equal(Role.Boss, Positions.ToRole(Position.GeneralManager));
        Assert.Equal(Position.GeneralManager, Positions.FromRole(Role.Boss));
    }

    [Theory]
    [InlineData("Boss", "GET", "/api/orders/3", false)]
    [InlineData("Boss", "GET", "/api/customers", false)]
    [InlineData("Boss", "POST", "/api/orders", true)]
    [InlineData("Boss", "POST", "/api/orders/3/assign", true)]
    [InlineData("Boss", "PUT", "/api/customers/3", true)]
    [InlineData("Boss", "DELETE", "/api/files/3", true)]
    [InlineData("Boss", "POST", "/api/files/3/restricted", true)]
    [InlineData("Boss", "POST", "/api/registrations/3/approve", true)]
    [InlineData("Boss", "POST", "/api/mexico", true)]
    // 自己的东西可以改
    [InlineData("Boss", "PUT", "/api/me/password", false)]
    [InlineData("Boss", "PUT", "/api/me/avatar", false)]
    [InlineData("Boss", "POST", "/api/me/inbox/read", false)]
    [InlineData("Boss", "POST", "/api/me/logout", false)]
    [InlineData("Boss", "POST", "/api/files", false)]
    [InlineData("Boss", "POST", "/api/auth/login", false)]
    // 别的角色不受影响
    [InlineData("Supervisor", "POST", "/api/orders/3/assign", false)]
    [InlineData("Sales", "POST", "/api/orders", false)]
    [InlineData(null, "POST", "/api/auth/login", false)]
    public void HttpGuardBlocksEveryWriteExceptTheBossesOwnData(string? role, string method, string path, bool blocked) =>
        Assert.Equal(blocked, BossGuard.Blocks(role, method, path));

    [Fact]
    public async Task BossSeesEveryOrderButGetsNoActions()
    {
        var boss = await NewBoss();
        var id = await NewPending("老板看的单");
        var d = await Orders.Detail(id, boss);
        Assert.Equal("老板看的单", d.CustomerName);
        Assert.Empty(d.Actions);
        var list = await Orders.Query(new OrderQuery { Keyword = "老板看的单" }, boss);
        Assert.Contains(list.Items, x => x.Id == id);
        // 服务层的写操作本来就按角色卡着（HTTP 层另有一道统一拦截）
        await Fails(40300, "只有主管可以定价", () => Orders.SetPrice(id, new PriceRequest { Price = 100 }, boss));
    }

    [Fact]
    public async Task BossSeesAllSalesCustomersReadOnly()
    {
        var boss = await NewBoss();
        await NewPending("王敏的客户");
        await NewPending("孙磊的客户", creator: "孙磊");

        var all = await Customers.List(boss, null);
        var a = Assert.Single(all, c => c.Name == "王敏的客户");
        var b = Assert.Single(all, c => c.Name == "孙磊的客户");
        Assert.Equal(("王敏", "孙磊"), (a.OwnerName, b.OwnerName));
        var onlyLei = await Customers.List(boss, null, U("孙磊").Id);
        Assert.Contains(onlyLei, c => c.Name == "孙磊的客户");
        Assert.DoesNotContain(onlyLei, c => c.Name == "王敏的客户");

        var d = await Customers.Detail(a.Id, boss);
        Assert.Equal((true, "王敏", 1), (d.ReadOnly, d.OwnerName, d.OrderCount));
        await Fails(40300, "只有销售可以使用客户功能", () => Customers.Create(new SaveCustomerRequest { Name = "x", ContactName = "y", ContactPhone = "13800000000", ProjectNo = "p" }, boss));
        await Fails(40300, "只有销售可以使用客户功能", () => Customers.Update(a.Id, new SaveCustomerRequest { Name = "王敏的客户", ContactName = "y", ContactPhone = "13800000000", ProjectNo = "p" }, boss));
        // 销售自己看时不是只读
        Assert.False((await Customers.Detail(a.Id, U("王敏"))).ReadOnly);
    }

    [Fact]
    public async Task StatsListEachSalesPerson()
    {
        await NewPending("销售统计甲");
        await NewClosed("销售统计甲");
        await NewPending("销售统计乙", creator: "孙磊");
        var s = await Stats.Month(null, null);
        Assert.Equal(await Db.Employees.CountAsync(e => e.Role == Role.Sales && e.Enabled), s.Sales.Count);
        Assert.Equal(s.Overview.Created - await Db.Orders.CountAsync(o => o.Status != OrderStatus.Voided && o.CreatedAt >= new DateTime(2026, 11, 1) && o.Creator!.Role != Role.Sales),
            s.Sales.Sum(x => x.Orders));
        var min = s.Sales.Single(x => x.Sales.Name == "王敏");
        Assert.True(min.Orders >= 2 && min.Closed >= 1 && min.Customers >= 1);
    }

    [Fact]
    public async Task OverviewCountsAndFlagsWhatIsStuck()
    {
        var boss = await NewBoss();
        var before = await Home.Boss(boss);

        var urgent = NewOrder("紧急没人领");
        urgent.Urgency = Urgency.Urgent;
        var urgentId = (await Orders.Create(urgent, U("王敏"))).Id;
        var normalId = await NewPending("普通没人领");
        var doneId = await NewAccepted("等验收的", service: ServiceType.Remote);
        await Orders.Start(doneId, U("王工"));
        await Orders.Complete(doneId, Done(U("王工")), U("王工"));

        var now = await Home.Boss(boss);
        Assert.Equal(before.OpenCount + 3, now.OpenCount);
        Assert.Equal(before.UrgentCount + 1, now.UrgentCount);
        Assert.Equal(before.MonthCreated + 3, now.MonthCreated);
        Assert.Equal(14, now.Daily.Count);
        Assert.Equal(before.Daily[^1] + 3, now.Daily[^1]);
        Assert.Equal(await Db.Employees.CountAsync(e => e.Role == Role.Engineer && e.Enabled), now.Timeline.Count);
        // 刚发布、刚提交：都还不用留意
        Assert.DoesNotContain(now.Attention, a => a.OrderId == urgentId || a.OrderId == normalId || a.OrderId == doneId);

        // 过了 1 小时：紧急的那张要留意了，普通的不算
        Tick(61);
        var later = await Home.Boss(boss);
        var u = Assert.Single(later.Attention, a => a.OrderId == urgentId);
        Assert.Equal(("r", true, "发布 1 小时还没人认领"), (u.Dot, u.Urgent, u.Text));
        Assert.DoesNotContain(later.Attention, a => a.OrderId == normalId || a.OrderId == doneId);

        // 过了 2 天：待验收的那张也要留意了
        Tick(60 * 48);
        var days = await Home.Boss(boss);
        var d = Assert.Single(days.Attention, a => a.OrderId == doneId);
        Assert.Equal("提交完工 2 天了，还没验收", d.Text);
        Assert.Contains("负责人 王工", d.Line);
    }
}
