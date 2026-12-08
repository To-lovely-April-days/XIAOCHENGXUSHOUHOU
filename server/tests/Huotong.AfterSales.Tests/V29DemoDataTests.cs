using Huotong.AfterSales.Api.Data;
using Huotong.AfterSales.Api.Domain;
using Huotong.AfterSales.Api.Dtos;
using Huotong.AfterSales.Api.Infrastructure;
using Huotong.AfterSales.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace Huotong.AfterSales.Tests;

/// <summary>v2.19 测试工单：生成之后各个角色的页面都能正常出数据；清理之后一点不剩，也不碰别的工单</summary>
public sealed class V29DemoDataTests : V12TestBase
{
    private string Uploads => Path.Combine(Root, "uploads");

    private async Task<Dictionary<string, CurrentUser>> NewAccounts()
    {
        var map = new Dictionary<string, CurrentUser>();
        foreach (var (name, phone, pos) in new[]
                 {
                     ("张辉-工程师", "19900000001", Position.Engineer), ("张辉-销售", "19900000002", Position.Sales),
                     ("张辉-销售主管", "19900000003", Position.SalesManager), ("张辉-售后主管", "19900000004", Position.Supervisor),
                     ("张辉-总经理", "19900000005", Position.GeneralManager)
                 })
        {
            var dto = await Admin.CreateEmployee(new EmployeeCreateRequest { Name = name, Phone = phone, Position = pos, Department = "售后部门" });
            map[name] = new CurrentUser(dto.Id, Positions.ToRole(pos), pos == Position.SalesManager);
        }
        return map;
    }

    [Fact]
    public async Task SeedNeedsTheTestAccounts()
    {
        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() => DemoData.SeedAsync(Db, Uploads, Clock.Now));
        Assert.Contains("找不到测试账号", ex.Message);
        Assert.False(await Db.Orders.AnyAsync(o => o.OrderNo.StartsWith(DemoData.NoPrefix)));
    }

    [Fact]
    public async Task SeedThenEveryRoleCanOpenEverythingThenPurgeLeavesNothing()
    {
        var u = await NewAccounts();
        var ordersBefore = await Db.Orders.CountAsync();
        var filesBefore = await Db.Files.IgnoreQueryFilters().CountAsync();
        var logsBefore = await Db.StatusLogs.CountAsync();

        var msg = await DemoData.SeedAsync(Db, Uploads, Clock.Now);
        Assert.Contains("已生成测试工单 13 张", msg);
        Db.ChangeTracker.Clear();
        // 再跑一次不会重复生成
        Assert.Contains("已经有测试工单了", await DemoData.SeedAsync(Db, Uploads, Clock.Now));
        Db.ChangeTracker.Clear();

        var demo = await Db.Orders.AsNoTracking().Where(o => o.OrderNo.StartsWith(DemoData.NoPrefix)).ToListAsync();
        Assert.Equal(13, demo.Count);
        Assert.All(demo, o => Assert.StartsWith(DemoData.CustomerPrefix, o.CustomerName));
        Assert.Equal(demo.Count, demo.Select(o => o.OrderNo).Distinct().Count());
        // 每种状态都有
        Assert.Equal(new[] { OrderStatus.Pending, OrderStatus.Accepted, OrderStatus.InProgress, OrderStatus.OnHold, OrderStatus.Submitted, OrderStatus.Closed }.ToHashSet(),
            demo.Select(o => o.Status).ToHashSet());
        // 照片文件真的写到了磁盘上
        var files = await Db.Files.IgnoreQueryFilters().AsNoTracking().Where(f => f.Path.Contains("demo-")).ToListAsync();
        Assert.NotEmpty(files);
        Assert.All(files, f => Assert.True(File.Exists(Path.Combine(Uploads, f.Path.Replace('/', Path.DirectorySeparatorChar)))));

        // 每张单，每个角色都能打开详情（工程师是负责人或待认领，都看得到）
        foreach (var o in demo)
            foreach (var who in u.Values)
            {
                // v2.23 普通销售只能打开归自己的单
                if (who.Role == Role.Sales && !who.SalesManager && o.SalesId != who.Id)
                {
                    await Assert.ThrowsAsync<BizException>(() => Orders.Detail(o.Id, who));
                    continue;
                }
                var d = await Orders.Detail(o.Id, who);
                Assert.Equal(o.OrderNo, d.OrderNo);
                if (who.Role == Role.Boss) Assert.Empty(d.Actions);
            }

        var eng = u["张辉-工程师"]; var sal = u["张辉-销售"]; var sup = u["张辉-售后主管"]; var boss = u["张辉-总经理"];
        var engHome = await Home.Engineer(eng);
        Assert.NotNull(engHome);
        Assert.NotEmpty((await Orders.Mine(eng, null)).Items);
        Assert.Contains((await Orders.Hall(null, eng)).Items, x => x.CustomerName.StartsWith(DemoData.CustomerPrefix));
        var month = await Hours.Month(eng.Id, Clock.Now.Year, Clock.Now.Month);
        Assert.True(month.TotalMinutes > 0);
        Assert.NotEmpty((await Orders.Created(sal, null)).Items);
        Assert.Contains(await Orders.ChargeTodos(sal), t => t.CustomerName == "测试-常州某制药有限公司");
        var supHome = await Home.Supervisor(sup);
        Assert.Contains(supHome.Todos, t => t.Type == "HoldRequest" && t.Title == "测试-苏州某生物科技有限公司");
        Assert.Contains(supHome.Todos, t => t.Type == "Submitted" && t.Title == "测试-泰州某医药研发中心");
        var bossHome = await Home.Boss(boss);
        // 总经理总览「要留意的」三种情况都各有一张
        Assert.Contains(bossHome.Attention, a => a.CustomerName == "测试-扬州某药业有限公司" && a.Dot == "r");
        Assert.Contains(bossHome.Attention, a => a.CustomerName == "测试-泰州某医药研发中心" && a.Text.Contains("还没验收"));
        Assert.Contains(bossHome.Attention, a => a.CustomerName == "测试-常州某制药有限公司" && a.Text.Contains("销售"));
        var stats = await new StatsService(Db, Clock, View, Hours).Month(null, null);
        Assert.Contains(stats.Sales, x => x.Sales.Name == "张辉-销售" && x.Orders > 0);
        Assert.Contains(stats.People, x => x.Engineer.Name == "张辉-工程师" && x.Minutes > 0);
        var customers = await new CustomerService(Db, Clock, View).List(sal, null);
        Assert.Contains(customers, c => c.Name == "测试-苏州某生物科技有限公司" && c.OrderCount == 2);
        Db.ChangeTracker.Clear();

        var purge = await DemoData.PurgeAsync(Db, Uploads);
        Assert.Contains("已清理测试工单 13 张", purge);
        Db.ChangeTracker.Clear();
        Assert.Equal(ordersBefore, await Db.Orders.CountAsync());
        Assert.Equal(filesBefore, await Db.Files.IgnoreQueryFilters().CountAsync());
        Assert.Equal(logsBefore, await Db.StatusLogs.CountAsync());
        Assert.False(await Db.Customers.AnyAsync(c => c.Name.StartsWith(DemoData.CustomerPrefix)));
        Assert.False(await Db.Punches.AnyAsync(p => p.EngineerId == eng.Id));
        Assert.All(files, f => Assert.False(File.Exists(Path.Combine(Uploads, f.Path.Replace('/', Path.DirectorySeparatorChar)))));
        // 账号还在
        Assert.Equal(5, await Db.Employees.CountAsync(e => e.Name.StartsWith("张辉-")));
    }
}
