using Huotong.AfterSales.Api.Domain;
using Huotong.AfterSales.Api.Dtos;
using Huotong.AfterSales.Api.Infrastructure;
using Huotong.AfterSales.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace Huotong.AfterSales.Tests;

/// <summary>v2.23 售后建单分享给销售；普通销售只看归自己的单；销售转接</summary>
public sealed class V31SalesShareTests : V11TestBase
{
    private readonly HandoverService Handover;
    private readonly CustomerService Customers;

    public V31SalesShareTests()
    {
        Handover = new HandoverService(Db, View, Clock);
        Customers = new CustomerService(Db, Clock, View);
    }

    private CurrentUser Wg => U("王工");
    private CurrentUser Min => U("王敏");
    private CurrentUser Lei => U("孙磊");

    private async Task<int> EngineerOrder(string customer, int? shareTo = null)
    {
        var r = NewOrder(customer);
        r.Source = OrderSource.CustomerDirect;
        r.ShareSalesId = shareTo;
        return (await Orders.Create(r, Wg)).Id;
    }

    [Fact]
    public async Task SalesCreatedOrderBelongsToCreatorAndOthersCannotSee()
    {
        var id = await NewPending("归属客户");
        var o = await Db.Orders.AsNoTracking().SingleAsync(x => x.Id == id);
        Assert.Equal((Min.Id, (int?)null, (DateTime?)null), (o.SalesId!.Value, o.SalesSharedById, o.SalesSharedAt));

        var d = await Orders.Detail(id, Min);
        Assert.Equal("王敏", d.Sales!.Name);
        Assert.False(d.SharedToMe);
        Assert.False(d.CanShareSales);
        await Fails(40300, "无权查看该工单", () => Orders.Detail(id, Lei));
        Assert.False((await Orders.Detail(id, Sup)).CanShareSales); // 销售提的单不用分享

        // 列表：王敏看得到，孙磊看不到；主管照旧
        Assert.Contains((await Orders.Query(new OrderQuery { Keyword = "归属客户" }, Min)).Items, x => x.Id == id);
        Assert.Empty((await Orders.Query(new OrderQuery { Keyword = "归属客户" }, Lei)).Items);
        Assert.Single((await Orders.Query(new OrderQuery { Keyword = "归属客户" }, Sup)).Items);
        Assert.DoesNotContain((await Orders.Created(Lei, null)).Items, x => x.Id == id);
        Assert.Contains((await Orders.Created(Min, null)).Items, x => x.Id == id);
        // 不带关键词时，销售列表里全是归自己的
        var all = await Db.Orders.AsNoTracking().ToDictionaryAsync(x => x.Id, x => x.SalesId);
        Assert.All((await Orders.Query(new OrderQuery { PageSize = 200 }, Lei)).Items, x => Assert.Equal(Lei.Id, all[x.Id]));
    }

    [Fact]
    public async Task EngineerSharesOnCreateThenChangesAndCancels()
    {
        var id = await EngineerOrder("分享客户", Min.Id);
        var o = await Db.Orders.AsNoTracking().SingleAsync(x => x.Id == id);
        Assert.Equal((Min.Id, Wg.Id, Clock.Now), (o.SalesId!.Value, o.SalesSharedById!.Value, o.SalesSharedAt!.Value));
        Assert.Contains(await Db.StatusLogs.Where(l => l.OrderId == id).Select(l => l.Text).ToListAsync(), t => t == "王工 把工单分享给销售 王敏");
        var note = await Db.Inbox.AsNoTracking().SingleAsync(x => x.OrderId == id && x.EmployeeId == Min.Id);
        Assert.Equal(("工单分享给你", "王工把这张工单分享给你"), (note.Title, note.Content));

        // 被分享的销售：看得到，带标记；别的销售看不到
        var d = await Orders.Detail(id, Min);
        Assert.True(d.SharedToMe);
        Assert.Equal(("王敏", "王工"), (d.Sales!.Name, d.SalesSharedByName));
        Assert.False(d.CanShareSales);
        Assert.False(d.CanAddAttachment); // 只是能看，不算提单方
        await Fails(40300, "无权查看该工单", () => Orders.Detail(id, Lei));
        var shared = await Orders.Query(new OrderQuery { Mine = "shared", PageSize = 200 }, Min);
        Assert.Contains(shared.Items, x => x.Id == id && x.SharedToMe);
        Assert.All(shared.Items, x => Assert.True(x.SharedToMe));
        var mine = await Orders.Query(new OrderQuery { Mine = "created", PageSize = 200 }, Min);
        Assert.DoesNotContain(mine.Items, x => x.Id == id);
        Assert.All(mine.Items, x => Assert.False(x.SharedToMe));
        Assert.True((await Orders.Detail(id, Wg)).CanShareSales);

        // 换一位
        Tick();
        await Fails(40900, "已经分享给 王敏 了", () => Orders.ShareSales(id, new ShareSalesRequest { SalesId = Min.Id }, Wg));
        await Fails(40000, "所选销售不存在或已停用", () => Orders.ShareSales(id, new ShareSalesRequest { SalesId = Wg.Id }, Wg));
        await Fails(40300, "只有建单人、负责工程师或主管可以分享给销售", () => Orders.ShareSales(id, new ShareSalesRequest { SalesId = Lei.Id }, U("刘工")));
        d = await Orders.ShareSales(id, new ShareSalesRequest { SalesId = Lei.Id }, Sup);
        Assert.Equal("孙磊", d.Sales!.Name);
        Assert.Equal("赵主管 把分享的销售由 王敏 换成 孙磊", d.Logs[^1].Text);
        await Fails(40300, "无权查看该工单", () => Orders.Detail(id, Min));
        Assert.True((await Orders.Detail(id, Lei)).SharedToMe);
        Assert.Contains(await Db.Inbox.AsNoTracking().Where(x => x.OrderId == id && x.EmployeeId == Min.Id).Select(x => x.Title).ToListAsync(), t => t == "工单不再分享给你");

        // 取消
        Tick();
        d = await Orders.ShareSales(id, new ShareSalesRequest(), Wg);
        Assert.Null(d.Sales);
        Assert.Equal("王工 取消了给销售 孙磊 的分享", d.Logs[^1].Text);
        await Fails(40300, "无权查看该工单", () => Orders.Detail(id, Lei));
        await Fails(40900, "这张工单还没有分享给销售", () => Orders.ShareSales(id, new ShareSalesRequest(), Wg));

        // 销售建的单不能分享；销售建单时带的分享被忽略
        var own = await NewPending("自己的客户");
        await Fails(40000, "销售自己提的工单不用分享", () => Orders.ShareSales(own, new ShareSalesRequest { SalesId = Lei.Id }, Sup));
        var r = NewOrder("忽略分享");
        r.ShareSalesId = Lei.Id;
        var x = await Orders.Create(r, Min);
        Assert.Equal("王敏", x.Sales!.Name);
        // 建单时选了不存在的销售
        await Fails(40000, "所选销售不存在或已停用", () => EngineerOrder("坏销售", 999999));
    }

    [Fact]
    public async Task HandoverMovesOrdersCustomersAndQuotes()
    {
        var open = await NewAccepted("转接进行中");
        var closedBefore = await Db.Orders.CountAsync(o => o.SalesId == Min.Id && (o.Status == OrderStatus.Closed || o.Status == OrderStatus.Voided));
        var openBefore = await Db.Orders.CountAsync(o => o.SalesId == Min.Id && o.Status != OrderStatus.Closed && o.Status != OrderStatus.Voided);
        Db.Customers.Add(new Customer { OwnerId = Min.Id, Name = "王敏独有", CreatedAt = Clock.Now, UpdatedAt = Clock.Now });
        Db.Customers.Add(new Customer { OwnerId = Min.Id, Name = "两边都有", CreatedAt = Clock.Now, UpdatedAt = Clock.Now });
        Db.Customers.Add(new Customer { OwnerId = Lei.Id, Name = "两边都有", CreatedAt = Clock.Now, UpdatedAt = Clock.Now });
        await Db.SaveChangesAsync();
        var custBefore = await Db.Customers.CountAsync(c => c.OwnerId == Min.Id);

        var info = await Handover.Info(Min.Id);
        Assert.Equal((openBefore, closedBefore, custBefore), (info.From.OpenOrders, info.From.ClosedOrders, info.From.Customers));
        Assert.Contains(info.Candidates, c => c.Sales.Name == "孙磊");
        Assert.DoesNotContain(info.Candidates, c => c.Sales.Name == "王敏");

        await Fails(40000, "请选择转接给哪位销售", () => Handover.Handover(Min.Id, new SalesHandoverRequest(), Sup));
        await Fails(40000, "不能转接给本人", () => Handover.Handover(Min.Id, new SalesHandoverRequest { ToId = Min.Id }, Sup));
        await Fails(40000, "接手的销售不存在或已停用", () => Handover.Handover(Min.Id, new SalesHandoverRequest { ToId = Wg.Id }, Sup));

        // 只转进行中的
        Tick();
        var res = await Handover.Handover(Min.Id, new SalesHandoverRequest { ToId = Lei.Id, ClosedOrders = false, Customers = false, Charges = false }, Sup);
        Assert.Equal((openBefore, 0, 0, false), (res.Orders, res.Customers, res.Charges, res.Disabled));
        Assert.Equal(("王敏", "孙磊"), (res.FromName, res.ToName));
        var d = await Orders.Detail(open, Lei);
        Assert.Equal("孙磊", d.Sales!.Name);
        Assert.Equal("王敏", d.Creator.Name); // 建单人不动
        Assert.True(d.SharedToMe);            // 不是他建的 → 标成「转给我的」
        Assert.True(d.CanAddAttachment);       // 销售提的单转过来：接手的人就是提单方
        Assert.Equal("销售由 王敏 转接给 孙磊（赵主管 操作）", d.Logs[^1].Text);
        await Fails(40300, "无权查看该工单", () => Orders.Detail(open, Min));
        Assert.Equal(closedBefore, await Db.Orders.CountAsync(o => o.SalesId == Min.Id));
        Assert.Single(await Db.Inbox.AsNoTracking().Where(x => x.EmployeeId == Lei.Id && x.Title == "工单转接给你").ToListAsync());

        // 剩下的全转，并停用
        Tick();
        res = await Handover.Handover(Min.Id, new SalesHandoverRequest { ToId = Lei.Id, Disable = true }, Sup);
        Assert.Equal((closedBefore, custBefore - 1, true), (res.Orders, res.Customers, res.Disabled));
        Assert.Equal(0, await Db.Orders.CountAsync(o => o.SalesId == Min.Id));
        Assert.Equal("两边都有", (await Db.Customers.AsNoTracking().SingleAsync(c => c.OwnerId == Min.Id)).Name);
        Assert.Contains(await Customers.List(Lei, null), c => c.Name == "王敏独有");
        Assert.False(Emp("王敏").Enabled);
        var after = await Handover.Info(Min.Id);
        Assert.Equal((0, 0, 1), (after.From.OpenOrders, after.From.ClosedOrders, after.From.Customers));
    }

    [Fact]
    public async Task ChargeGoesToTheOrdersSales()
    {
        // 售后建的单分享给王敏 → 要收费时固定交给王敏报价，不用再选
        var id = await EngineerOrder("收费分享客户", Min.Id);
        var o = await Db.Orders.AsNoTracking().SingleAsync(x => x.Id == id);
        if (o.Status == OrderStatus.Pending) await Orders.Claim(id, Wg);
        var d = await Orders.DecideCharge(id, new ChargeDecideRequest { Charge = true, Reason = "过保维修" }, Wg);
        Assert.Equal(Min.Id, (await Db.OrderCharges.AsNoTracking().SingleAsync(c => c.OrderId == id)).SalesId);

        // 有报价没处理完时不能换人；转接会把待报价一起带走
        await Fails(40900, "王敏 还有一笔收费在等报价，先处理完再换人", () => Orders.ShareSales(id, new ShareSalesRequest { SalesId = Lei.Id }, Wg));
        var res = await Handover.Handover(Min.Id, new SalesHandoverRequest { ToId = Lei.Id, ClosedOrders = false, Customers = false }, Sup);
        Assert.True(res.Charges >= 1);
        Assert.Equal(Lei.Id, (await Db.OrderCharges.AsNoTracking().SingleAsync(c => c.OrderId == id)).SalesId);
        Assert.True((await Orders.Detail(id, Lei)).Charge!.CanQuote);
    }
}

/// <summary>v2.24 销售主管的「人员管理」：看团队名下、转单（不能停用账号）</summary>
public sealed class V32SalesTeamTests : V11TestBase
{
    private Huotong.AfterSales.Api.Controllers.SalesTeamController Ctl(CurrentUser u)
    {
        var claims = new List<System.Security.Claims.Claim>
        {
            new(ClaimsExtensions.UserIdClaim, u.Id.ToString()),
            new(ClaimsExtensions.RoleClaim, u.Role.ToString()),
        };
        if (u.SalesManager) claims.Add(new(ClaimsExtensions.SalesManagerClaim, "1"));
        var c = new Huotong.AfterSales.Api.Controllers.SalesTeamController(new HandoverService(Db, View, Clock));
        c.ControllerContext = new Microsoft.AspNetCore.Mvc.ControllerContext
        {
            HttpContext = new Microsoft.AspNetCore.Http.DefaultHttpContext
            {
                User = new System.Security.Claims.ClaimsPrincipal(new System.Security.Claims.ClaimsIdentity(claims, "test"))
            }
        };
        return c;
    }

    [Fact]
    public async Task ManagerSeesTeamAndHandsOverButCannotDisable()
    {
        var min = U("王敏"); var lei = U("孙磊");
        var boss = new CurrentUser(lei.Id, Role.Sales, SalesManager: true);
        var id = await NewPending("团队转接客户");

        // 普通销售不行
        await Fails(40300, "只有销售主管可以管理销售团队", () => Ctl(min).Team());
        await Fails(40300, "只有销售主管可以管理销售团队", () => Ctl(min).Info(min.Id));
        await Fails(40300, "只有销售主管可以管理销售团队", () => Ctl(min).Handover(min.Id, new SalesHandoverRequest { ToId = lei.Id }));

        var team = (await Ctl(boss).Team()).Data!;
        Assert.Contains(team, x => x.Sales.Name == "王敏" && x.OpenOrders > 0 && x.Enabled && x.PositionName != "");
        Assert.Contains(team, x => x.Sales.Name == "孙磊");
        Assert.DoesNotContain(team, x => x.Sales.Name == "王工"); // 工程师不在销售团队里

        // 不能转工程师；不能停用账号
        await Fails(40300, "只能转接销售名下的工单和客户", () => Ctl(boss).Info(U("王工").Id));
        await Fails(40300, "停用账号要找总经理助理或管理员", () => Ctl(boss).Handover(min.Id, new SalesHandoverRequest { ToId = lei.Id, Disable = true }));

        var info = (await Ctl(boss).Info(min.Id)).Data!;
        var res = (await Ctl(boss).Handover(min.Id, new SalesHandoverRequest { ToId = lei.Id })).Data!;
        Assert.Equal(info.From.OpenOrders + info.From.ClosedOrders, res.Orders);
        Assert.True(Emp("王敏").Enabled);
        Assert.Equal(lei.Id, (await Db.Orders.AsNoTracking().SingleAsync(o => o.Id == id)).SalesId);
        Assert.Contains(await Db.StatusLogs.Where(l => l.OrderId == id).Select(l => l.Text).ToListAsync(), t => t == "销售由 王敏 转接给 孙磊（孙磊 操作）");

        // 停用且名下已经转空的人不再列出来
        Db.ChangeTracker.Clear();
        await Db.Employees.Where(x => x.Id == min.Id).ExecuteUpdateAsync(s => s.SetProperty(x => x.Enabled, false));
        Assert.DoesNotContain((await Ctl(boss).Team()).Data!, x => x.Sales.Name == "王敏"); // 已经转空了 → 不列
    }
}
