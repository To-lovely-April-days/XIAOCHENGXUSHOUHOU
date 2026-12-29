using System.Text.Json;
using Huotong.AfterSales.Api.Domain;
using Huotong.AfterSales.Api.Dtos;
using Huotong.AfterSales.Api.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace Huotong.AfterSales.Api.Services;

/// <summary>补卡申请里存的内容（OrderRequest.Payload）：给哪一次到场补离场卡、补成几点</summary>
public class SupplementPayload
{
    public int ArrivePunchId { get; set; }
    public int EngineerId { get; set; }
    public DateTime ArriveTime { get; set; }
    public DateTime LeaveTime { get; set; }

    public static SupplementPayload? Parse(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return null;
        try { return JsonSerializer.Deserialize<SupplementPayload>(json); }
        catch (JsonException) { return null; }
    }

    /// <summary>「12月7日 09:00 到场，离场补成 18:30」</summary>
    public string Text => $"{TimeText.MdHm(ArriveTime)} 到场，离场补成 {TimeText.Hm(LeaveTime)}";
}

/// <summary>
/// v2.32 工程师自己申请补卡。忘了打离场卡（到场后当天没离场卡，过了当天就算缺卡），原来只能找主管补录；
/// 现在本人可以填离场时间和原因提交申请，售后主管同意才补上、驳回就保持缺卡。主管仍然可以不等申请直接补录。
/// 只能给自己的缺卡申请；同一次缺卡同时只能有一条申请在等审批。时间的规则和主管补录完全一样。
/// </summary>
public partial class OrderService
{
    /// <summary>还在等审批的补卡申请，按对应的到场打卡分</summary>
    public static Dictionary<int, OrderRequest> PendingSupplements(IEnumerable<OrderRequest> requests)
    {
        var map = new Dictionary<int, OrderRequest>();
        foreach (var r in requests.Where(r => r.Type == OrderRequestType.SupplementPunch && r.Status == RequestStatus.Pending))
        {
            var p = SupplementPayload.Parse(r.Payload);
            if (p != null) map.TryAdd(p.ArrivePunchId, r);
        }
        return map;
    }

    private static DateTime WallClock(DateTime t) => new(t.Year, t.Month, t.Day, t.Hour, t.Minute, t.Second);

    public async Task<OrderDetail> RequestSupplement(int id, SupplementApplyRequest r, CurrentUser user)
    {
        EnsureRole(user, Role.Engineer, "只有工程师可以申请补卡，主管请直接补录");
        if (r.ArrivePunchId == null) throw BizException.BadRequest("缺少对应的到场打卡");
        if (r.Time == null) throw BizException.BadRequest("请选择离场时间");
        var note = Req(r.Reason, "补卡原因", 200);
        await using var tx = await WriteLock();
        var o = await Load(id);
        OrderViewBuilder.EnsureCanView(o, user);
        await _db.EnsureCanModifyOrder(id);
        var arrive = await _db.Punches.FirstOrDefaultAsync(p => p.Id == r.ArrivePunchId && p.OrderId == o.Id)
                     ?? throw BizException.NotFound("未找到对应的到场打卡");
        if (arrive.EngineerId != user.Id) throw BizException.Forbidden("只能给自己的打卡申请补卡");
        var now = _clock.Now;
        var leaveTime = WallClock(r.Time.Value);
        var mine = await _db.Punches.Where(p => p.EngineerId == arrive.EngineerId).ToListAsync();
        var err = PunchCalculator.ValidateSupplementLeave(mine.Select(PunchInfo.From), arrive.Id, leaveTime, now);
        if (err != null) throw BizException.BadRequest(ForEngineer(err));
        var pending = await _db.OrderRequests.Where(x => x.OrderId == id && x.Type == OrderRequestType.SupplementPunch && x.Status == RequestStatus.Pending).ToListAsync();
        if (PendingSupplements(pending).ContainsKey(arrive.Id)) throw BizException.Conflict("这次缺卡已经有一条补卡申请在等审批");

        var me = await _view.LoadEmployee(user.Id);
        var payload = new SupplementPayload { ArrivePunchId = arrive.Id, EngineerId = arrive.EngineerId, ArriveTime = arrive.Time, LeaveTime = leaveTime };
        _db.OrderRequests.Add(new OrderRequest
        {
            OrderId = o.Id, Type = OrderRequestType.SupplementPunch, Status = RequestStatus.Pending, RequesterId = me.Id, CreatedAt = now,
            Note = note, Payload = JsonSerializer.Serialize(payload)
        });
        AddLog(o, me, $"{me.Name} 申请补卡：{payload.Text}（{note}）", o.Status, now, LogKind.Info);
        await _db.SaveChangesAsync();
        await tx.CommitAsync();
        await _notifier.NotifyAsync("补卡申请",
            $"{me.Name} 申请给 **{o.CustomerName}**（{o.OrderNo}）补卡：{payload.Text}。原因：{note}，请审批。", await SupervisorPhones(o));
        await PushSupervisors(o, me, now, "有申请待审批", Cut($"{me.Name}申请补卡：{note}", 60));
        return await _view.BuildDetail(id, user);
    }

    /// <summary>补录校验的提示是写给主管看的，工程师自己申请时换个说法</summary>
    private static string ForEngineer(string err) => err switch
    {
        "该到场打卡已有离场记录，无需补录" => "这次到场已经有离场记录，不用补卡",
        "今天的到场仍在计时中，请工程师自行离场打卡" => "今天的到场还在计时，直接打离场卡就行",
        "离场时间不能晚于该工程师之后的下一次打卡" => "离场时间不能晚于你之后的下一次打卡",
        _ => err
    };

    /// <summary>主管同意补卡：按申请里的时间补一条离场卡。同意前再按当前的打卡核对一遍（可能已经被直接补录过）</summary>
    private async Task<OrderDetail> ApproveSupplement(WorkOrder o, OrderRequest req, Employee me, DateTime now,
        Microsoft.EntityFrameworkCore.Storage.IDbContextTransaction tx, CurrentUser user)
    {
        var p = SupplementPayload.Parse(req.Payload) ?? throw BizException.BadRequest("申请内容不完整，请驳回后让对方重新提交");
        var arrive = await _db.Punches.FirstOrDefaultAsync(x => x.Id == p.ArrivePunchId && x.OrderId == o.Id)
                     ?? throw BizException.Conflict("对应的到场打卡已经不在了，请驳回这条申请");
        var theirs = await _db.Punches.Where(x => x.EngineerId == arrive.EngineerId).ToListAsync();
        var err = PunchCalculator.ValidateSupplementLeave(theirs.Select(PunchInfo.From), arrive.Id, p.LeaveTime, now);
        if (err != null) throw BizException.Conflict(err + "，请驳回这条申请");
        var who = req.Requester?.Name ?? "";
        _db.Punches.Add(new Punch
        {
            OrderId = o.Id, EngineerId = arrive.EngineerId, Kind = PunchKind.Leave, Time = p.LeaveTime, Address = "",
            IsSupplement = true, SupplementById = me.Id, SupplementReason = $"{req.Note}（{who} 申请）", SupplementAt = now
        });
        Decide(req, RequestStatus.Approved, me, now, null);
        AddLog(o, me, $"{me.Name} 同意补卡申请：{who} {TimeText.Md(p.LeaveTime)} 离场 {TimeText.Hm(p.LeaveTime)}", o.Status, now, LogKind.Status);
        await _db.SaveChangesAsync();
        await tx.CommitAsync();
        if (req.Requester != null)
            await _notifier.NotifyAsync("补卡申请已同意",
                $"**{o.CustomerName}**（{o.OrderNo}）{TimeText.Md(p.LeaveTime)} 的离场卡已补成 {TimeText.Hm(p.LeaveTime)}，当天工时已重新计算。", new[] { req.Requester.Phone });
        await Push(o, me, now, "补卡申请已同意", $"{me.Name}已同意，{TimeText.Md(p.LeaveTime)} 离场补成 {TimeText.Hm(p.LeaveTime)}", req.Requester);
        return await _view.BuildDetail(o.Id, user);
    }

    /// <summary>主管直接补录了这次缺卡：还在等审批的补卡申请自动撤销（由 AdminService.Supplement 在保存前调用）</summary>
    public static void CancelSupplementRequests(IEnumerable<OrderRequest> pendingOfOrder, int arrivePunchId, DateTime now)
    {
        foreach (var r in pendingOfOrder.Where(r => r.Type == OrderRequestType.SupplementPunch && r.Status == RequestStatus.Pending))
        {
            if (SupplementPayload.Parse(r.Payload)?.ArrivePunchId != arrivePunchId) continue;
            r.Status = RequestStatus.Cancelled;
            r.DeciderId = null;
            r.DecidedAt = now;
            r.Reply = "主管已直接补录";
        }
    }
}
