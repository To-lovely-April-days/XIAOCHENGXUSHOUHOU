using Huotong.AfterSales.Api.Domain;
using Huotong.AfterSales.Api.Dtos;
using Huotong.AfterSales.Api.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace Huotong.AfterSales.Tests;

/// <summary>v2.32 工程师自己申请补卡：填离场时间和原因，售后主管同意才补上；驳回保持缺卡；主管仍可直接补录</summary>
public sealed class V36SupplementRequestTests : V13TestBase
{
    private CurrentUser Wang => U("王工");
    private CurrentUser Liu => U("刘工");
    private CurrentUser Sales => U("王敏");
    private const string Customer = "补卡测试客户";

    private SupplementApplyRequest At(int punchId, int hour, int minute, string? reason = "手机没电了", int dayOffset = 0) => new()
    {
        ArrivePunchId = punchId, Reason = reason,
        Time = new DateTime(_day.Year, _day.Month, _day.Day, hour, minute, 0).AddDays(dayOffset)
    };

    private DateTime _day;

    /// <summary>王工到场后没打离场卡，过了一天。返回（工单，那条到场卡）</summary>
    private async Task<(int Id, int PunchId)> Missing()
    {
        var id = await NewAccepted(Customer, "王工");
        var arrive = (await Arrive(Wang, id)).Punch;
        _day = Clock.Now.Date;
        Clock.Now = Clock.Now.AddDays(1);
        Db.ChangeTracker.Clear();
        return (id, arrive.Id);
    }

    private IssueDetailDto Issue(OrderDetail d) => d.IssueDetails.Single(i => i.Type == IssueType.MissingPunch);

    [Fact]
    public async Task EngineerRequestsAndSupervisorApproves()
    {
        var (id, punchId) = await Missing();
        var d = await Orders.Detail(id, Wang);
        Assert.True(Issue(d).CanRequestSupplement);
        Assert.False(Issue(d).HasPendingSupplement);
        // 主管、同事看这条缺卡：不能替他申请
        Assert.False(Issue(await Orders.Detail(id, Sup)).CanRequestSupplement);

        Notifier.Sent.Clear();
        d = await Orders.RequestSupplement(id, At(punchId, 18, 30), Wang);
        var req = Assert.Single(d.Requests);
        Assert.Equal(OrderRequestType.SupplementPunch, req.Type);
        Assert.Equal($"补卡：{_day.Month}月{_day.Day}日 13:42 到场，离场补成 18:30。原因：手机没电了", req.Text);
        Assert.Equal(punchId, req.PunchId);
        Assert.True(req.CanCancel);
        Assert.False(Issue(d).CanRequestSupplement);
        Assert.True(Issue(d).HasPendingSupplement);
        // 还没批：仍然是缺卡，没有离场卡
        Assert.Contains(IssueType.MissingPunch, d.Issues);
        Assert.DoesNotContain(d.Punches, p => p.Kind == PunchKind.Leave);
        Assert.Contains(Notifier.Sent, n => n.Title == "补卡申请" && n.Mobiles.Contains(Emp("赵主管").Phone) && n.Text.Contains("手机没电了"));
        await Fails(40900, "这次缺卡已经有一条补卡申请在等审批", () => Orders.RequestSupplement(id, At(punchId, 19, 0), Wang));

        // 主管首页：出现在「申请」里，原来那条「缺离场卡」待办不再重复列
        var todos = (await Home.Supervisor(Sup)).Todos.Where(t => t.OrderId == id).ToList();
        Assert.Contains(todos, t => t.Type == "SupplementRequest" && t.RequestId == req.Id && t.Subtitle == $"王工 申请补卡 {_day.Month}月{_day.Day}日 离场 18:30：手机没电了");
        Assert.DoesNotContain(todos, t => t.Type == "MissingPunch");

        var sup = await Orders.Detail(id, Sup);
        Assert.True(sup.Requests.Single().CanDecide);
        await Fails(40300, "只有主管可以审批申请", () => Orders.ApproveRequest(id, req.Id, Liu));

        Notifier.Sent.Clear();
        d = await Orders.ApproveRequest(id, req.Id, Sup);
        Assert.Equal(RequestStatus.Approved, d.Requests.Single().Status);
        Assert.DoesNotContain(IssueType.MissingPunch, d.Issues);
        var leave = d.Punches.Single(p => p.Kind == PunchKind.Leave);
        Assert.True(leave.IsSupplement);
        Assert.Equal("赵主管", leave.SupplementBy!.Name);
        Assert.Equal("手机没电了（王工 申请）", leave.SupplementReason);
        Assert.Equal(new DateTime(_day.Year, _day.Month, _day.Day, 18, 30, 0), leave.Time);
        Assert.Equal(4 * 60 + 47, leave.PairMinutes);
        Assert.Contains(Notifier.Sent, n => n.Title == "补卡申请已同意" && n.Mobiles.Contains(Emp("王工").Phone));
        Assert.Contains(await Db.StatusLogs.Where(l => l.OrderId == id).Select(l => l.Text).ToListAsync(), t => t.StartsWith("赵主管 同意补卡申请：王工"));
        // 工时跟着算上
        var month = await Hours.Month(Wang.Id, _day.Year, _day.Month);
        Assert.Equal(4 * 60 + 47, month.Days.Single(x => x.Date == DateOnly.FromDateTime(_day)).Minutes);
        // 补好了就不能再申请、再同意
        await Fails(40000, "这次到场已经有离场记录，不用补卡", () => Orders.RequestSupplement(id, At(punchId, 19, 0), Wang));
        await Fails(40900, "该申请已处理", () => Orders.ApproveRequest(id, req.Id, Sup));
    }

    [Fact]
    public async Task RejectKeepsItMissingAndEngineerCanApplyAgain()
    {
        var (id, punchId) = await Missing();
        var d = await Orders.RequestSupplement(id, At(punchId, 23, 0), Wang);
        Notifier.Sent.Clear();
        d = await Orders.RejectRequest(id, d.Requests.Single().Id, new ReplyRequest { Reply = "客户说你 6 点就走了" }, Sup);
        Assert.Equal(RequestStatus.Rejected, d.Requests.Single().Status);
        Assert.Contains(Notifier.Sent, n => n.Title == "申请被驳回" && n.Text.Contains("补卡申请被驳回：客户说你 6 点就走了"));
        d = await Orders.Detail(id, Wang);
        Assert.Contains(IssueType.MissingPunch, d.Issues);
        Assert.True(Issue(d).CanRequestSupplement);
        Assert.Contains((await Home.Supervisor(Sup)).Todos, t => t.OrderId == id && t.Type == "MissingPunch");

        // 再申请一次，自己撤回
        d = await Orders.RequestSupplement(id, At(punchId, 18, 0), Wang);
        var again = d.Requests.Single(r => r.Status == RequestStatus.Pending);
        await Fails(40300, "只能撤回本人的申请", () => Orders.CancelRequest(id, again.Id, Liu));
        d = await Orders.CancelRequest(id, again.Id, Wang);
        Assert.True(Issue(d).CanRequestSupplement);
        Assert.DoesNotContain(d.Punches, p => p.Kind == PunchKind.Leave);
    }

    [Fact]
    public async Task OnlyOwnMissingPunchWithValidTime()
    {
        var (id, punchId) = await Missing();
        await Fails(40300, "无权查看该工单", () => Orders.RequestSupplement(id, At(punchId, 18, 0), Liu));
        // 同一张单的协助人也不能替别人申请
        await Orders.SetAssistants(id, new AssistantsRequest { EngineerIds = new() { Liu.Id } }, Sup);
        await Fails(40300, "只能给自己的打卡申请补卡", () => Orders.RequestSupplement(id, At(punchId, 18, 0), Liu));
        Assert.False(Issue(await Orders.Detail(id, Liu)).CanRequestSupplement);
        await Fails(40300, "只有工程师可以申请补卡，主管请直接补录", () => Orders.RequestSupplement(id, At(punchId, 18, 0), Sup));
        await Fails(40300, "只有工程师可以申请补卡，主管请直接补录", () => Orders.RequestSupplement(id, At(punchId, 18, 0), Sales));
        await Fails(40000, "请填写补卡原因", () => Orders.RequestSupplement(id, At(punchId, 18, 0, " "), Wang));
        await Fails(40000, "请选择离场时间", () => Orders.RequestSupplement(id, new SupplementApplyRequest { ArrivePunchId = punchId, Reason = "x" }, Wang));
        await Fails(40000, "离场时间必须晚于到场时间", () => Orders.RequestSupplement(id, At(punchId, 9, 0), Wang));
        await Fails(40000, "离场时间必须与到场在同一天", () => Orders.RequestSupplement(id, At(punchId, 9, 0, dayOffset: 1), Wang));
        await Fails(40400, "未找到对应的到场打卡", () => Orders.RequestSupplement(id, At(99999, 18, 0), Wang));
        Assert.Empty((await Orders.Detail(id, Wang)).Requests);

        // 今天的到场还在计时：不算缺卡，直接打离场卡
        var b = await NewAccepted(Customer + "二", "刘工");
        var today = (await Arrive(Liu, b)).Punch;
        _day = Clock.Now.Date;
        await Fails(40000, "今天的到场还在计时，直接打离场卡就行", () => Orders.RequestSupplement(b, At(today.Id, 23, 0), Liu));
        Assert.Empty((await Orders.Detail(b, Liu)).IssueDetails);
    }

    [Fact]
    public async Task DirectSupplementBySupervisorCancelsThePendingRequest()
    {
        var (id, punchId) = await Missing();
        var d = await Orders.RequestSupplement(id, At(punchId, 18, 30), Wang);
        var req = d.Requests.Single();
        await Admin.Supplement(new SupplementRequest
        {
            OrderId = id, ArrivePunchId = punchId, Kind = PunchKind.Leave, Reason = "电话确认过",
            Time = new DateTime(_day.Year, _day.Month, _day.Day, 17, 0, 0)
        }, Sup);
        Db.ChangeTracker.Clear();
        d = await Orders.Detail(id, Wang);
        var r = d.Requests.Single();
        Assert.Equal(RequestStatus.Cancelled, r.Status);
        Assert.Equal("主管已直接补录", r.Reply);
        Assert.Equal("电话确认过", d.Punches.Single(p => p.Kind == PunchKind.Leave).SupplementReason);
        Assert.Empty(d.IssueDetails);
        await Fails(40900, "该申请已处理", () => Orders.ApproveRequest(id, req.Id, Sup));
        Assert.DoesNotContain((await Home.Supervisor(Sup)).Todos, t => t.OrderId == id && (t.Type == "SupplementRequest" || t.Type == "MissingPunch"));
    }

    [Fact]
    public async Task RequestSurvivesReassignAndIsReminded()
    {
        var (id, punchId) = await Missing();
        var d = await Orders.RequestSupplement(id, At(punchId, 18, 30), Wang);
        var req = d.Requests.Single();
        // 改派给别人：王工的缺卡还在，申请不跟着撤销
        await Orders.Assign(id, new AssignRequest { EngineerId = Liu.Id }, Sup);
        Db.ChangeTracker.Clear();
        Assert.Equal(RequestStatus.Pending, (await Db.OrderRequests.AsNoTracking().SingleAsync(x => x.Id == req.Id)).Status);

        // 满 3 天没批：提醒售后主管
        Clock.Now = Clock.Now.AddDays(3);
        Notifier.Sent.Clear();
        await Orders.RemindPending();
        var n = Assert.Single(Notifier.Sent, x => x.Text.Contains(Customer));
        Assert.Equal("有申请待审批", n.Title);
        Assert.Contains("已等 3 天：王工申请补卡", n.Text);

        // 王工已经退出本单，主管照样能批
        Db.ChangeTracker.Clear();
        d = await Orders.ApproveRequest(id, req.Id, Sup);
        Assert.Empty(d.IssueDetails);
        Assert.Equal(Wang.Id, d.Punches.Single(p => p.Kind == PunchKind.Leave).Engineer.Id);
    }
}
