using System.Text.Json;
using Huotong.AfterSales.Api.Domain;
using Huotong.AfterSales.Api.Dtos;
using Huotong.AfterSales.Api.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace Huotong.AfterSales.Api.Services;

/// <summary>修改设备资料申请里存的内容（OrderRequest.Payload）</summary>
public class DeviceEditPayload
{
    public string ProjectNo { get; set; } = "";
    public List<DeviceItemDto> Devices { get; set; } = new();
    /// <summary>提交申请那一刻算出来的「原来 → 改成」，之后工单再变也照这个显示</summary>
    public List<string> Changes { get; set; } = new();

    public static DeviceEditPayload? Parse(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return null;
        try { return JsonSerializer.Deserialize<DeviceEditPayload>(json); }
        catch (JsonException) { return null; }
    }
}

/// <summary>
/// v2.29 修改设备资料（项目编号 + 设备的名称 / 型号 / 编号）。工单建好之后原来改不了。
/// 售后主管、还没开始处理时的建单人：直接改；这张单的工程师、销售、开始处理后的建单人：提交申请，主管同意才改、驳回就不改。
/// 已闭环 / 已作废的工单谁都不能改。每次改动都在工单记录里留一条「原来 → 改成」。
/// </summary>
public partial class OrderService
{
    private async Task<List<OrderDevice>> CurrentDevices(WorkOrder o) =>
        DeviceRules.WithLegacy(o, await _db.OrderDevices.Where(x => x.OrderId == o.Id).OrderBy(x => x.Seq).ThenBy(x => x.Id).ToListAsync());

    /// <summary>项目编号：原来有的不能改成空；老单原来就没有的，可以继续空着</summary>
    private static string EditProjectNo(WorkOrder o, string? input) =>
        string.IsNullOrWhiteSpace(o.ProjectNo) ? Opt(input, "项目编号", 50) ?? "" : Req(input, "项目编号", 50);

    /// <summary>把设备资料换成新的一份（设备表整份重写；兼容列和汇总文字跟着更新）</summary>
    private void ApplyDevices(WorkOrder o, List<OrderDevice> current, string projectNo, List<OrderDevice> devices)
    {
        o.ProjectNo = projectNo;
        _db.OrderDevices.RemoveRange(current.Where(x => x.Id > 0)); // Id = 0 是老单临时拼出来的那一台，库里没有
        foreach (var d in devices)
            _db.OrderDevices.Add(new OrderDevice { OrderId = o.Id, Seq = d.Seq, Name = d.Name, Sn = d.Sn, Model = d.Model });
        o.DeviceModel = devices.Count == 0 ? "" : DeviceRules.Title(devices[0]);
        o.DeviceSn = devices.Count == 0 ? "" : devices[0].Sn;
        o.DeviceText = DeviceRules.Summary(devices);
    }

    public async Task<OrderDetail> EditDevices(int id, DeviceEditRequest r, CurrentUser user)
    {
        await using var tx = await WriteLock();
        var o = await Load(id);
        OrderViewBuilder.EnsureCanView(o, user);
        await _db.EnsureCanModifyOrder(id);
        var (mode, denied) = DeviceRules.EditModeOf(o, user);
        if (denied != null) throw denied;
        var projectNo = EditProjectNo(o, r.ProjectNo);
        var devices = DeviceRules.Normalize(r.Devices);
        DeviceRules.Validate(devices);
        var current = await CurrentDevices(o);
        var changes = DeviceRules.Diff(o.ProjectNo, current, projectNo, devices);
        if (changes.Count == 0) throw BizException.BadRequest("设备资料没有改动");
        if (await _db.OrderRequests.AnyAsync(x => x.OrderId == id && x.Type == OrderRequestType.EditDevice && x.Status == RequestStatus.Pending))
            throw BizException.Conflict(mode == DeviceRules.EditMode.Direct
                ? "这张单有一条修改设备资料的申请还没处理，请先同意或驳回它"
                : "这张单已经有一条修改设备资料的申请在等审批");
        var me = await _view.LoadEmployee(user.Id);
        var now = _clock.Now;
        var text = string.Join("；", changes);

        if (mode == DeviceRules.EditMode.Direct)
        {
            ApplyDevices(o, current, projectNo, devices);
            AddLog(o, me, $"{me.Name} 修改设备资料：{text}", o.Status, now, LogKind.Info);
            await _db.SaveChangesAsync();
            await tx.CommitAsync();
            // 已经有人在干活了，让负责人知道资料变了
            if (o.Assignee != null && o.Assignee.Id != me.Id)
                await Push(o, me, now, "设备资料已修改", Cut($"{me.Name}修改了设备资料：{text}", 60), o.Assignee);
            return await _view.BuildDetail(id, user);
        }

        var note = Req(r.Note, "修改原因", 200);
        var payload = new DeviceEditPayload
        {
            ProjectNo = projectNo, Changes = changes,
            Devices = devices.Select(d => new DeviceItemDto { Name = d.Name, Sn = d.Sn, Model = d.Model }).ToList()
        };
        _db.OrderRequests.Add(new OrderRequest
        {
            OrderId = o.Id, Type = OrderRequestType.EditDevice, Status = RequestStatus.Pending, RequesterId = me.Id, CreatedAt = now,
            Note = note, Payload = JsonSerializer.Serialize(payload)
        });
        AddLog(o, me, $"{me.Name} 申请修改设备资料：{text}（{note}）", o.Status, now, LogKind.Info);
        await _db.SaveChangesAsync();
        await tx.CommitAsync();
        await _notifier.NotifyAsync("设备资料修改申请",
            $"{me.Name} 申请修改 **{o.CustomerName}**（{o.OrderNo}）的设备资料：{text}。原因：{note}，请审批。", await SupervisorPhones(o));
        await PushSupervisors(o, me, now, "有申请待审批", Cut($"{me.Name}申请修改设备资料：{note}", 60));
        return await _view.BuildDetail(id, user);
    }


    /// <summary>主管同意修改设备资料：按申请里的内容改。工单在申请之后又变过的话，以申请的内容为准整份覆盖</summary>
    private async Task<OrderDetail> ApproveDeviceEdit(WorkOrder o, OrderRequest req, Employee me, DateTime now,
        Microsoft.EntityFrameworkCore.Storage.IDbContextTransaction tx, CurrentUser user)
    {
        if (o.Status is OrderStatus.Closed or OrderStatus.Voided)
            throw BizException.Conflict($"工单当前为「{EnumText.Status(o.Status)}」，不能修改设备资料");
        var p = DeviceEditPayload.Parse(req.Payload) ?? throw BizException.BadRequest("申请内容不完整，请驳回后让对方重新提交");
        var projectNo = EditProjectNo(o, p.ProjectNo);
        var devices = DeviceRules.Normalize(p.Devices.Select(d => new DeviceItem { Name = d.Name, Sn = d.Sn, Model = d.Model }));
        DeviceRules.Validate(devices);
        var current = await CurrentDevices(o);
        var changes = DeviceRules.Diff(o.ProjectNo, current, projectNo, devices);
        ApplyDevices(o, current, projectNo, devices);
        Decide(req, RequestStatus.Approved, me, now, null);
        var text = changes.Count == 0 ? "内容和现在一样" : string.Join("；", changes);
        AddLog(o, me, $"{me.Name} 同意修改设备资料：{text}", o.Status, now, LogKind.Info);
        await _db.SaveChangesAsync();
        await tx.CommitAsync();
        if (req.Requester != null)
            await _notifier.NotifyAsync("设备资料修改已同意", $"**{o.CustomerName}**（{o.OrderNo}）的设备资料已按你的申请修改：{text}", new[] { req.Requester.Phone });
        await Push(o, me, now, b =>
        {
            b.Add("设备资料修改已同意", $"{me.Name}已同意，设备资料已更新", req.Requester);
            if (o.Assignee != null && o.Assignee.Id != req.RequesterId) b.Add("设备资料已修改", Cut($"设备资料已更新：{text}", 60), o.Assignee);
        });
        return await _view.BuildDetail(o.Id, user);
    }
}
