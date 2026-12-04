using Huotong.AfterSales.Api.Dtos;
using Huotong.AfterSales.Api.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace Huotong.AfterSales.Tests;

/// <summary>v2.6 站内提醒（铃铛）：工单动作给收件人各存一条，不给操作人本人；看过之后全部已读</summary>
public sealed class V26InboxTests : V12TestBase
{
    private CurrentUser Liu => U("刘工");

    [Fact]
    public async Task AssignPutsOneItemInTheEngineersInboxOnly()
    {
        var d = await Orders.Create(new CreateOrderRequest
        {
            Kind = "Install", CustomerName = "提醒客户", ContactName = "张工", ContactPhone = "13800001234",
            Address = "苏州市工业园区星湖街 1 号", Latitude = 31.30, Longitude = 120.72, ProjectNo = "HT-2026-200", SatSigned = false,
            Devices = new() { new DeviceItem { Name = "高压反应釜", Model = "HTR-250" } }, InstallNote = "一台", AssigneeId = Liu.Id
        }, Sup);

        var mine = await Db.Inbox.Where(x => x.EmployeeId == Liu.Id).ToListAsync();
        var one = Assert.Single(mine);
        Assert.Equal((d.Id, "提醒客户", d.OrderNo), (one.OrderId, one.Customer, one.OrderNo));
        Assert.False(string.IsNullOrEmpty(one.Title));
        Assert.Null(one.ReadAt);
        // 操作人本人（主管）不收
        Assert.Empty(await Db.Inbox.Where(x => x.EmployeeId == Sup.Id).ToListAsync());
    }
}
