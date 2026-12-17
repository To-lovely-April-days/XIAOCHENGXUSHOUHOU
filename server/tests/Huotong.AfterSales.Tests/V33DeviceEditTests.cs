using Huotong.AfterSales.Api.Domain;
using Huotong.AfterSales.Api.Dtos;
using Huotong.AfterSales.Api.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace Huotong.AfterSales.Tests;

/// <summary>
/// v2.29 修改设备资料：主管、还没开始处理时的建单人直接改；工程师、销售、开始处理后的建单人要申请，主管同意才改、驳回不改；
/// 已闭环 / 已作废不能改；每次改动留记录。
/// </summary>
public sealed class V33DeviceEditTests : V13TestBase
{
    private CurrentUser Sales => U("王敏");
    private CurrentUser Wang => U("王工");
    private CurrentUser Liu => U("刘工");

    private static DeviceEditRequest Edit(string projectNo, string? note, params DeviceItem[] devices) =>
        new() { ProjectNo = projectNo, Note = note, Devices = devices.ToList() };

    private async Task<int> NewBySales() =>
        (await Orders.Create(NewOrder13("设备资料客户", ServiceType.Remote, Dev("高压反应釜", "SN-1", "HTR-250")), Sales)).Id;

    private List<string> Logs(int id) => Db.StatusLogs.AsNoTracking().Where(l => l.OrderId == id).OrderBy(l => l.Id).Select(l => l.Text).ToList();

    [Fact]
    public async Task CreatorEditsDirectlyBeforeWorkStartsThenMustRequest()
    {
        var id = await NewBySales();
        var d = await Orders.Detail(id, Sales);
        Assert.Equal("direct", d.DeviceEdit);
        Assert.Null((await Orders.Detail(id, Wang)).DeviceEdit); // 还没认领的工程师不能改
        await Fails(40300, "只有这张单的工程师、销售或建单人可以申请修改设备资料", () => Orders.EditDevices(id, Edit("HT-2026-001", "x", Dev("a", "", "")), Wang));

        await Fails(40000, "设备资料没有改动", () => Orders.EditDevices(id, Edit(" HT-2026-001 ", null, Dev("高压反应釜", "SN-1", "HTR-250")), Sales));
        d = await Orders.EditDevices(id, Edit("HT-2026-002", null, Dev("50ml快开反应釜", "SN-1", "ZN-50KC"), Dev("搅拌器", "", "")), Sales);
        Assert.Equal("HT-2026-002", d.ProjectNo);
        Assert.Equal(new[] { "50ml快开反应釜 ZN-50KC", "搅拌器" }, d.Devices.Select(x => x.Title));
        Assert.Equal("50ml快开反应釜 ZN-50KC 等 2 台", d.DeviceText);
        Assert.Empty(d.Requests);
        Assert.Contains("王敏 修改设备资料：项目编号 「HT-2026-001」 → 「HT-2026-002」；设备 1 名称 「高压反应釜」 → 「50ml快开反应釜」；设备 1 型号 「HTR-250」 → 「ZN-50KC」；新增设备 2：搅拌器", Logs(id));
        var row = OrderRow(id);
        Assert.Equal("50ml快开反应釜 ZN-50KC", row.DeviceModel);
        Assert.Equal("SN-1", row.DeviceSn);

        // 认领（待启动）后建单人还能直接改；开始处理后就要申请
        await Orders.Claim(id, Wang);
        Assert.Equal("direct", (await Orders.Detail(id, Sales)).DeviceEdit);
        Assert.Equal("request", (await Orders.Detail(id, Wang)).DeviceEdit);
        await Orders.Start(id, Wang);
        Assert.Equal("request", (await Orders.Detail(id, Sales)).DeviceEdit);
        await Fails(40000, "请填写修改原因", () => Orders.EditDevices(id, Edit("HT-2026-003", " ", Dev("50ml快开反应釜", "SN-1", "ZN-50KC")), Sales));
        d = await Orders.EditDevices(id, Edit("HT-2026-003", "编号录错了", Dev("50ml快开反应釜", "SN-1", "ZN-50KC"), Dev("搅拌器", "", "")), Sales);
        Assert.Equal("HT-2026-002", d.ProjectNo); // 还没批，不变
        Assert.True(d.HasPendingDeviceEdit);
        var req = Assert.Single(d.Requests);
        Assert.Equal(OrderRequestType.EditDevice, req.Type);
        Assert.Equal("修改设备资料：编号录错了", req.Text);
        Assert.Equal(new[] { "项目编号 「HT-2026-002」 → 「HT-2026-003」" }, req.Changes);
        Assert.True(req.CanCancel);
        // 销售本人撤回
        d = await Orders.CancelRequest(id, req.Id, Sales);
        Assert.False(d.HasPendingDeviceEdit);
        Assert.Contains("王敏 撤回修改设备资料的申请", Logs(id));
    }

    [Fact]
    public async Task EngineerRequestsSupervisorApprovesOrRejects()
    {
        var id = await NewBySales();
        await Orders.Assign(id, new AssignRequest { EngineerId = Wang.Id, AssistantIds = new() { Liu.Id } }, Sup);
        await Orders.Start(id, Wang);
        Notifier.Sent.Clear();

        var d = await Orders.EditDevices(id, Edit("HT-2026-001", "现场铭牌是 500 的", Dev("高压反应釜", "SN-1", "HTR-500")), Wang);
        var req = Assert.Single(d.Requests);
        Assert.Equal("高压反应釜 HTR-250", d.DeviceText);
        Assert.Contains(Notifier.Sent, n => n.Title == "设备资料修改申请");
        // 同一张单同时只能有一条
        await Fails(40900, "这张单已经有一条修改设备资料的申请在等审批", () => Orders.EditDevices(id, Edit("HT-2026-009", "再改", Dev("高压反应釜", "SN-1", "HTR-500")), Liu));
        await Fails(40900, "这张单有一条修改设备资料的申请还没处理，请先同意或驳回它", () => Orders.EditDevices(id, Edit("HT-2026-009", null, Dev("高压反应釜", "SN-1", "HTR-500")), Sup));
        // 主管首页有这条待办
        var home = await Home.Supervisor(Sup);
        Assert.Contains(home.Todos, t => t.Type == "DeviceEditRequest" && t.RequestId == req.Id && t.Subtitle == "王工 申请修改设备资料：现场铭牌是 500 的");
        var sd = await Orders.Detail(id, Sup);
        Assert.True(sd.Requests.Single().CanDecide);
        Assert.Equal("HTR-500", sd.Requests.Single().Devices!.Single().Model);

        // 驳回：不改
        d = await Orders.RejectRequest(id, req.Id, new ReplyRequest { Reply = "合同上就是 250" }, Sup);
        Assert.Equal("高压反应釜 HTR-250", d.DeviceText);
        Assert.Equal(RequestStatus.Rejected, d.Requests.Single().Status);
        Assert.Contains("赵主管 驳回修改设备资料的申请（合同上就是 250）", Logs(id));

        // 协助人再提一次，主管同意：改过去
        d = await Orders.EditDevices(id, Edit("HT-2026-001", "拍了铭牌照片", Dev("高压反应釜", "SN-1", "HTR-500"), Dev("冷凝器", "C-9", "")), Liu);
        var req2 = d.Requests.Single(r => r.Status == RequestStatus.Pending);
        d = await Orders.ApproveRequest(id, req2.Id, Sup);
        Assert.Equal("高压反应釜 HTR-500 等 2 台", d.DeviceText);
        Assert.Equal(new[] { "高压反应釜 HTR-500", "冷凝器" }, d.Devices.Select(x => x.Title));
        Assert.False(d.HasPendingDeviceEdit);
        Assert.Contains("赵主管 同意修改设备资料：设备 1 型号 「HTR-250」 → 「HTR-500」；新增设备 2：冷凝器", Logs(id));
        Assert.Equal(2, await Db.OrderDevices.CountAsync(x => x.OrderId == id));
        await Fails(40900, "该申请已处理", () => Orders.ApproveRequest(id, req2.Id, Sup));

        // 主管自己直接改（删掉一台）
        d = await Orders.EditDevices(id, Edit("HT-2026-001", null, Dev("高压反应釜", "SN-1", "HTR-500")), Sup);
        Assert.Equal("direct", d.DeviceEdit);
        Assert.Equal("高压反应釜 HTR-500", d.DeviceText);
        Assert.Contains("赵主管 修改设备资料：删除设备 2：冷凝器", Logs(id));
    }

    [Fact]
    public async Task ClosedOrVoidedCannotBeEditedAndPendingRequestIsCancelled()
    {
        var id = await NewBySales();
        await Orders.Claim(id, Wang);
        await Orders.Start(id, Wang);
        var d = await Orders.EditDevices(id, Edit("HT-2026-777", "改编号", Dev("高压反应釜", "SN-1", "HTR-250")), Wang);
        var reqId = d.Requests.Single().Id;
        // 提交完工后申请还在，闭环后自动撤销
        await Orders.Complete(id, new CompleteRequest { FormVersion = 2, FaultCause = "参数错误", Solution = "重设参数", RunStatus = RunStatus.Normal, CustomerConfirm = "电话确认", WorkContent = "远程处理完成" }, Wang);
        Assert.True((await Orders.Detail(id, Sup)).HasPendingDeviceEdit);
        await Orders.SetPrice(id, new PriceRequest { Price = 0 }, Sup);
        d = await Orders.Close(id, Sup);
        Assert.Equal(RequestStatus.Cancelled, d.Requests.Single(r => r.Id == reqId).Status);
        Assert.Null(d.DeviceEdit);
        await Fails(40900, "工单已闭环，不能修改设备资料", () => Orders.EditDevices(id, Edit("HT-2026-778", null, Dev("a", "", "")), Sup));
        Assert.Equal("HT-2026-001", OrderRow(id).ProjectNo);

        var v = await NewBySales();
        await Orders.Void(v, new ReasonRequest(), Sup);
        await Fails(40900, "工单已作废，不能修改设备资料", () => Orders.EditDevices(v, Edit("HT-2026-778", null, Dev("a", "", "")), Sales));
    }

    [Fact]
    public async Task OldOrdersKeepTheirDeviceAndMayLeaveProjectNoEmpty()
    {
        // 老单一：升级时补成「一台没有名称的设备」，没有项目编号
        var a = await NewBySales();
        Db.OrderDevices.RemoveRange(Db.OrderDevices.Where(x => x.OrderId == a));
        Db.OrderDevices.Add(new OrderDevice { OrderId = a, Seq = 1, Name = "", Sn = "SN-OLD", Model = "HTR-250" });
        // 老单二：设备表里一行都没有，只在工单上留了型号和编号
        var b = await NewBySales();
        Db.OrderDevices.RemoveRange(Db.OrderDevices.Where(x => x.OrderId == b));
        foreach (var o in Db.Orders.Where(x => x.Id == a || x.Id == b))
        {
            o.ProjectNo = ""; o.DeviceModel = "HTR-250"; o.DeviceSn = "SN-OLD"; o.DeviceText = "HTR-250";
        }
        await Db.SaveChangesAsync();
        Db.ChangeTracker.Clear();

        foreach (var id in new[] { a, b })
        {
            var d = await Orders.Detail(id, Sales);
            var dev = Assert.Single(d.Devices); // 面板里带得出原来那台
            Assert.Equal(("", "HTR-250", "SN-OLD"), (dev.Name, dev.Model, dev.Sn));
            // 原样提交 = 没有改动；项目编号原来就空，可以继续空着
            await Fails(40000, "设备资料没有改动", () => Orders.EditDevices(id, Edit("", null, Dev("", "SN-OLD", "HTR-250")), Sales));
            d = await Orders.EditDevices(id, Edit("", null, Dev("高压反应釜", "SN-OLD", "HTR-250")), Sales);
            Assert.Equal("", d.ProjectNo);
            Assert.Equal("高压反应釜 HTR-250", d.DeviceText);
            Assert.Contains("王敏 修改设备资料：设备 1 名称 空 → 「高压反应釜」", Logs(id));
            Assert.Equal(1, await Db.OrderDevices.CountAsync(x => x.OrderId == id));
            // 补上项目编号以后就不能再清空
            await Orders.EditDevices(id, Edit("HT-OLD-1", null, Dev("高压反应釜", "SN-OLD", "HTR-250")), Sales);
            await Fails(40000, "请填写项目编号", () => Orders.EditDevices(id, Edit("", null, Dev("高压反应釜", "SN-OLD", "HTR-500")), Sales));
        }
    }
}
