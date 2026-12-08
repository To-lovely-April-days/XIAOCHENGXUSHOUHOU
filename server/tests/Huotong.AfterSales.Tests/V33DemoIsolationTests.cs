using Huotong.AfterSales.Api.Domain;
using Huotong.AfterSales.Api.Dtos;
using Huotong.AfterSales.Api.Infrastructure;
using Huotong.AfterSales.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace Huotong.AfterSales.Tests;

/// <summary>v2.25 测试账号 / 测试工单和正式数据互相看不到（AppDbContext.DemoView + 查询过滤）</summary>
public sealed class V33DemoIsolationTests : V11TestBase
{
    private async Task<CurrentUser> DemoEngineer()
    {
        var e = new Employee
        {
            Name = "测试工程师", Phone = "19900000001", Role = Role.Engineer, Position = Position.Engineer,
            Department = "售后部门", Enabled = true, IsDemo = true, CreatedAt = Clock.Now
        };
        Db.Employees.Add(e);
        await Db.SaveChangesAsync();
        return new CurrentUser(e.Id, Role.Engineer);
    }

    private static CreateOrderRequest Req(string customer)
    {
        var r = NewOrder(customer);
        r.Source = OrderSource.CustomerDirect;
        return r;
    }

    [Fact]
    public async Task DemoAndRealDataAreInvisibleToEachOther()
    {
        var demo = await DemoEngineer();
        var wg = U("王工");
        var sup = Sup;

        // 正式工程师建一张正式单
        Db.DemoView = false;
        var realId = (await Orders.Create(Req("正式客户甲"), wg)).Id;

        // 测试账号建一张单：自动带测试标记，单号不占 SH- 流水
        Db.DemoView = true;
        var demoId = (await Orders.Create(Req("隔离测试客户"), demo)).Id;
        Db.DemoView = null;
        var rows = await Db.Orders.AsNoTracking().Where(o => o.Id == realId || o.Id == demoId).ToDictionaryAsync(o => o.Id);
        Assert.True(rows[demoId].IsDemo);
        Assert.StartsWith("CST-", rows[demoId].OrderNo);
        Assert.False(rows[realId].IsDemo);
        Assert.StartsWith("SH-", rows[realId].OrderNo);

        // 正式账号：列表、详情、人员名单里都没有测试的
        Db.DemoView = false;
        Assert.Empty((await Orders.Query(new OrderQuery { Keyword = "隔离测试客户" }, sup)).Items);
        await Assert.ThrowsAsync<BizException>(() => Orders.Detail(demoId, sup));
        Assert.Single((await Orders.Query(new OrderQuery { Keyword = "正式客户甲" }, sup)).Items);
        Assert.DoesNotContain(await Db.Employees.AsNoTracking().ToListAsync(), e => e.IsDemo);
        Assert.All(await Db.StatusLogs.AsNoTracking().ToListAsync(), l => Assert.NotEqual(demoId, l.OrderId));

        // 测试账号：只看得到测试单和测试账号
        Db.DemoView = true;
        var mine = (await Orders.Query(new OrderQuery { PageSize = 200 }, demo)).Items;
        Assert.Equal(new[] { demoId }, mine.Select(x => x.Id).ToArray());
        await Assert.ThrowsAsync<BizException>(() => Orders.Detail(realId, demo));
        Assert.Equal("隔离测试客户", (await Orders.Detail(demoId, demo)).CustomerName);
        Assert.All(await Db.Employees.AsNoTracking().ToListAsync(), e => Assert.True(e.IsDemo));
        Assert.All(await Db.StatusLogs.AsNoTracking().ToListAsync(), l => Assert.Equal(demoId, l.OrderId));

        // 不分的时候（启动、命令行）两边都在
        Db.DemoView = null;
        Assert.Equal(2, await Db.Orders.CountAsync(o => o.Id == realId || o.Id == demoId));
    }

    [Fact]
    public async Task PhoneOfDemoAccountStillCountsAsTaken()
    {
        await DemoEngineer();
        Db.DemoView = false;
        // 正式账号看不到测试账号，但手机号查重要看得到，不然会撞唯一索引
        Assert.True(await Db.Employees.IgnoreQueryFilters().AnyAsync(e => e.Phone == "19900000001"));
        Assert.False(await Db.Employees.AnyAsync(e => e.Phone == "19900000001"));
    }
}
