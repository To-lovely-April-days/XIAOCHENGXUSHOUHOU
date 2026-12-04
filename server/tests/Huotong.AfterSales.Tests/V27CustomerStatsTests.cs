using Huotong.AfterSales.Api.Domain;
using Huotong.AfterSales.Api.Dtos;
using Huotong.AfterSales.Api.Infrastructure;
using Huotong.AfterSales.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace Huotong.AfterSales.Tests;

/// <summary>v2.14 销售的客户（每人一份、从工单自动整理、可新建和编辑）与主管统计</summary>
public sealed class V27CustomerStatsTests : V12TestBase
{
    private readonly CustomerService Customers;
    private readonly StatsService Stats;
    private CurrentUser Min => U("王敏");
    private CurrentUser Lei => U("孙磊");

    public V27CustomerStatsTests()
    {
        Customers = new CustomerService(Db, Clock, View);
        Stats = new StatsService(Db, Clock, View, Hours);
    }

    private static SaveCustomerRequest Body(string name) => new()
    {
        Name = name, ContactName = "李工", ContactPhone = "139 0000 5678", ProjectNo = "HT-2026-300",
        Address = "常州市新北区黄河西路 8 号", Latitude = 31.81, Longitude = 119.97, Note = "进厂要提前预约", SatSigned = true, SatDate = "2025-01-20",
        Devices = new() { new DeviceItem { Name = "高压反应釜", Sn = "HT2501-0007", Model = "HTR-500" }, new DeviceItem() }
    };

    [Fact]
    public async Task OrdersBecomeCustomersOfTheSalesWhoCreatedThemOnly()
    {
        await NewPending("整理客户甲");
        await NewPending("整理客户甲");
        await NewPending("整理客户乙", creator: "孙磊");

        var mine = await Customers.List(Min, null);
        var a = Assert.Single(mine, c => c.Name == "整理客户甲");
        Assert.Equal((2, 2, "张工"), (a.OrderCount, a.ActiveCount, a.ContactName));
        Assert.DoesNotContain(mine, c => c.Name == "整理客户乙");
        Assert.Contains(await Customers.List(Lei, null), c => c.Name == "整理客户乙");
        // 再打开一次不会重复整理
        Assert.Single(await Customers.List(Min, "整理客户"));
        Assert.Equal(1, await Db.Customers.CountAsync(c => c.OwnerId == Min.Id && c.Name == "整理客户甲"));
    }

    [Fact]
    public async Task OnlySalesCanUseCustomers()
    {
        await Fails(40300, "只有销售可以使用客户功能", () => Customers.List(U("王工"), null));
        await Fails(40300, "只有销售可以使用客户功能", () => Customers.Create(Body("主管建的"), Sup));
    }

    [Fact]
    public async Task CreateEditAndKeepOthersOut()
    {
        var d = await Customers.Create(Body("新建客户丙"), Min);
        Assert.Equal(("新建客户丙", "李工", "13900005678", "HT-2026-300", 0, false), (d.Name, d.ContactName, d.ContactPhone, d.ProjectNo, d.OrderCount, d.NameLocked));
        Assert.Equal("HTR-500", Assert.Single(d.Devices).Model);
        await Fails(40900, "已经有这个客户了", () => Customers.Create(Body("新建客户丙"), Min));
        // 另一位销售可以有同名客户，但看不到、改不了这一个
        await Customers.Create(Body("新建客户丙"), Lei);
        await Fails(40400, "客户不存在", () => Customers.Detail(d.Id, Lei));
        await Fails(40400, "客户不存在", () => Customers.Update(d.Id, Body("新建客户丙"), Lei));

        var bad = Body("新建客户丁");
        bad.ContactPhone = "abc";
        await Fails(40000, "联系电话格式不正确", () => Customers.Create(bad, Min));
        bad = Body("新建客户丁");
        bad.ProjectNo = " ";
        await Fails(40000, "请填写项目编号", () => Customers.Create(bad, Min));

        // 没有工单时可以改名
        var renamed = await Customers.Update(d.Id, Body("新建客户丙（改）"), Min);
        Assert.Equal("新建客户丙（改）", renamed.Name);
    }

    [Fact]
    public async Task DetailListsOrdersAndLocksTheNameOnceThereAreOrders()
    {
        var d = await Customers.Create(Body("有单客户"), Min);
        var id = await NewClosed("有单客户");
        await NewPending("有单客户", creator: "孙磊");

        var detail = await Customers.Detail(d.Id, Min);
        Assert.Equal((1, true), (detail.OrderCount, detail.NameLocked));
        Assert.Equal(id, Assert.Single(detail.Orders).Id);
        await Fails(40000, "这个客户已经有工单，客户单位名称不能改", () => Customers.Update(d.Id, Body("换个名字"), Min));
        // 其他资料照样能改
        var body = Body("有单客户");
        body.ContactName = "周工";
        Assert.Equal("周工", (await Customers.Update(d.Id, body, Min)).ContactName);
    }

    [Fact]
    public async Task MonthStatsAddUp()
    {
        var before = await Stats.Month(null, null);
        await NewPending("统计客户");
        await NewClosed("统计客户");
        await NewAccepted("统计客户二", service: ServiceType.Factory);

        var s = await Stats.Month(null, null);
        Assert.Equal((2026, 11, true), (s.Year, s.Month, s.IsCurrent));
        Assert.Equal(before.Overview.Created + 3, s.Overview.Created);
        Assert.Equal(before.Overview.Closed + 1, s.Overview.Closed);
        Assert.Equal(s.Overview.Created, s.Overview.Closed + s.Overview.Active);
        Assert.Equal(s.Overview.Created, s.Overview.Onsite + s.Overview.Remote + s.Overview.Factory);
        Assert.Equal(s.Overview.Created, s.Overview.Weeks.Sum(w => w.Count));
        Assert.Single(s.Overview.Weeks, w => w.Current);
        Assert.Equal(before.Overview.Factory + 1, s.Overview.Factory);
        Assert.Equal(s.Overview.Created, s.Charge.ChargedCount + s.Charge.FreeCount + s.Charge.UnpricedCount);
        Assert.Equal(before.Charge.FreeCount + 1, s.Charge.FreeCount);

        var row = Assert.Single(s.Customers.Top, c => c.Name == "统计客户");
        Assert.Equal((2, 1, 1), (row.Count, row.Closed, row.Active));
        Assert.Equal(before.Customers.Count + 2, s.Customers.Count);
        Assert.Equal(before.Customers.NewCount + 2, s.Customers.NewCount);
        Assert.Equal(before.Customers.RepeatCount + 1, s.Customers.RepeatCount);

        Assert.Equal(await Db.Employees.CountAsync(e => e.Role == Role.Engineer && e.Enabled), s.People.Count);
        var wang = Assert.Single(s.People, p => p.Engineer.Name == "王工");
        var wangBefore = before.People.Single(p => p.Engineer.Name == "王工");
        Assert.Equal(wangBefore.Orders + 2, wang.Orders);
        Assert.Equal(s.Overview.OnsiteMinutes, s.People.Sum(p => p.Minutes));

        // 上个月没有这三张
        var prev = await Stats.Month(2026, 10);
        Assert.False(prev.IsCurrent);
        Assert.DoesNotContain(prev.Customers.Top, c => c.Name == "统计客户");
        await Fails(40000, "月份不正确", () => Stats.Month(2026, 13));
    }
}
