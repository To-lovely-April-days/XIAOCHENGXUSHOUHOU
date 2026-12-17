using System.Globalization;
using System.Text.RegularExpressions;
using Huotong.AfterSales.Api.Domain;
using Huotong.AfterSales.Api.Dtos;
using Huotong.AfterSales.Api.Infrastructure;

namespace Huotong.AfterSales.Api.Services;

/// <summary>
/// v1.3 设备资料规则的唯一来源（CHANGES-v1.3 §3）：设备清单归一化、设备文字（title / 汇总）、SAT 时间格式与修改权限。
/// 两个前端不得自己拼汇总文字，一律显示服务端的 deviceText。
/// </summary>
public static class DeviceRules
{
    public const int Max = 20;
    public const int FieldMax = 100;
    public const string None = "未填设备";

    private static readonly Regex MonthRe = new(@"^\d{4}-(0[1-9]|1[0-2])$", RegexOptions.Compiled);

    /// <summary>名称与型号都非空 → 「名称 型号」；只有其一 → 那一个；都空 → 编号</summary>
    public static string Title(string? name, string? sn, string? model)
    {
        var n = (name ?? "").Trim();
        var m = (model ?? "").Trim();
        if (n.Length > 0 && m.Length > 0) return $"{n} {m}";
        if (n.Length > 0) return n;
        if (m.Length > 0) return m;
        return (sn ?? "").Trim();
    }

    public static string Title(OrderDevice d) => Title(d.Name, d.Sn, d.Model);

    /// <summary>设备汇总文字（= deviceText）：0 台 → 未填设备；1 台 → 它的 title；n 台 → 「第 1 台的 title 等 n 台」</summary>
    public static string Summary(IReadOnlyList<OrderDevice> devices) => devices.Count switch
    {
        0 => None,
        1 => Title(devices[0]),
        _ => $"{Title(devices[0])} 等 {devices.Count} 台"
    };

    /// <summary>
    /// 设备清单归一化（§3.1）：请求里有 devices（含 []）→ 用它，忽略旧字段；没有（省略 / null）→ 旧客户端，
    /// deviceModel / deviceSn 任一非空白时合成一台。三项各自 Trim，全空的行与 null 元素丢弃，剩下的按原顺序编号。
    /// 不做长度 / 台数校验（见 Validate）。
    /// </summary>
    public static List<OrderDevice> Normalize(CreateOrderRequest r)
    {
        var source = r.Devices ?? new List<DeviceItem> { new() { Name = "", Sn = r.DeviceSn, Model = r.DeviceModel } };
        var result = new List<OrderDevice>();
        foreach (var it in source)
        {
            if (it == null) continue;
            var d = new OrderDevice { Name = (it.Name ?? "").Trim(), Sn = (it.Sn ?? "").Trim(), Model = (it.Model ?? "").Trim() };
            if (d.Name.Length == 0 && d.Sn.Length == 0 && d.Model.Length == 0) continue;
            d.Seq = result.Count + 1;
            result.Add(d);
        }
        return result;
    }

    /// <summary>修改设备资料时用：和建单同一套归一化（各项 Trim，全空的行丢掉，按顺序编号）</summary>
    public static List<OrderDevice> Normalize(IEnumerable<DeviceItem?>? items)
    {
        var result = new List<OrderDevice>();
        foreach (var it in items ?? Array.Empty<DeviceItem?>())
        {
            if (it == null) continue;
            var d = new OrderDevice { Name = (it.Name ?? "").Trim(), Sn = (it.Sn ?? "").Trim(), Model = (it.Model ?? "").Trim() };
            if (d.Name.Length == 0 && d.Sn.Length == 0 && d.Model.Length == 0) continue;
            d.Seq = result.Count + 1;
            result.Add(d);
        }
        return result;
    }

    // ---------- v2.29 修改设备资料 ----------

    public enum EditMode { None, Direct, Request }

    /// <summary>
    /// 当前登录人怎么改这张单的设备资料（详情里的 deviceEdit 与接口校验共用）。o 须带 Assistants、Exits。
    /// 已闭环 / 已作废：谁都不能改。售后主管（含管理员）：直接改。建单人：工单还没开始处理（待认领、待启动）时直接改，开始之后要申请。
    /// 负责工程师、协助人、归属销售：要申请。其他人不能改。
    /// </summary>
    public static (EditMode Mode, BizException? Denied) EditModeOf(WorkOrder o, CurrentUser user)
    {
        if (o.Status == OrderStatus.Closed) return (EditMode.None, BizException.Conflict("工单已闭环，不能修改设备资料"));
        if (o.Status == OrderStatus.Voided) return (EditMode.None, BizException.Conflict("工单已作废，不能修改设备资料"));
        if (user.Role == Role.Supervisor) return (EditMode.Direct, null);
        if (user.Role is Role.Boss or Role.Assistant) return (EditMode.None, BizException.Forbidden("你只能查看这张工单，不能修改设备资料"));
        if (OrderViewBuilder.IsFormer(o, user)) return (EditMode.None, BizException.Forbidden(OrderViewBuilder.FormerDenied));
        var creator = o.CreatorId == user.Id;
        if (creator && o.Status is OrderStatus.Pending or OrderStatus.Accepted) return (EditMode.Direct, null);
        var involved = creator || o.AssigneeId == user.Id || o.SalesId == user.Id || o.Assistants.Any(a => a.EngineerId == user.Id);
        return involved ? (EditMode.Request, null)
            : (EditMode.None, BizException.Forbidden("只有这张单的工程师、销售或建单人可以申请修改设备资料"));
    }

    private static string Show(string? v) => string.IsNullOrWhiteSpace(v) ? "空" : $"「{v.Trim()}」";

    /// <summary>一条条说清楚改了什么：「项目编号「A」→「B」」「设备 1 型号「a」→「b」」「新增设备 2：…」「删除设备 3：…」。没改动返回空列表</summary>
    public static List<string> Diff(string? oldProjectNo, IReadOnlyList<OrderDevice> oldDevices, string newProjectNo, IReadOnlyList<OrderDevice> newDevices)
    {
        var list = new List<string>();
        if ((oldProjectNo ?? "").Trim() != newProjectNo) list.Add($"项目编号 {Show(oldProjectNo)} → {Show(newProjectNo)}");
        for (var i = 0; i < Math.Max(oldDevices.Count, newDevices.Count); i++)
        {
            var a = i < oldDevices.Count ? oldDevices[i] : null;
            var b = i < newDevices.Count ? newDevices[i] : null;
            if (a == null) { list.Add($"新增设备 {i + 1}：{Title(b!)}"); continue; }
            if (b == null) { list.Add($"删除设备 {i + 1}：{Title(a)}"); continue; }
            if (a.Name != b.Name) list.Add($"设备 {i + 1} 名称 {Show(a.Name)} → {Show(b.Name)}");
            if (a.Model != b.Model) list.Add($"设备 {i + 1} 型号 {Show(a.Model)} → {Show(b.Model)}");
            if (a.Sn != b.Sn) list.Add($"设备 {i + 1} 编号 {Show(a.Sn)} → {Show(b.Sn)}");
        }
        return list;
    }

    /// <summary>归一化后的校验（§3.1 第 2、3 条）：台数与各项长度</summary>
    /// <summary>
    /// 工单现有的设备清单。极少数老单在设备表里没有行、只在工单上留了一句型号 / 编号：
    /// 这时把它当成一台设备（Id = 0，不在库里），免得修改时把原来的文字弄丢。
    /// </summary>
    public static List<OrderDevice> WithLegacy(WorkOrder o, List<OrderDevice> rows)
    {
        if (rows.Count > 0) return rows;
        var model = (o.DeviceModel ?? "").Trim();
        var sn = (o.DeviceSn ?? "").Trim();
        if (model == "" && sn == "") return rows;
        return new List<OrderDevice> { new() { OrderId = o.Id, Seq = 1, Name = "", Sn = sn, Model = model } };
    }

    public static void Validate(IReadOnlyList<OrderDevice> devices)
    {
        if (devices.Count > Max) throw BizException.BadRequest($"设备最多 {Max} 台");
        foreach (var d in devices)
        {
            if (d.Name.Length > FieldMax) throw BizException.BadRequest($"设备名称不能超过 {FieldMax} 个字");
            if (d.Sn.Length > FieldMax) throw BizException.BadRequest($"设备编号不能超过 {FieldMax} 个字");
            if (d.Model.Length > FieldMax) throw BizException.BadRequest($"设备型号不能超过 {FieldMax} 个字");
        }
    }

    public static string SatText(bool satSigned) => satSigned ? "已完成" : "未完成";

    /// <summary>时间栏的标签：已完成 SAT → SAT 完成时间；未完成 → 发货时间</summary>
    public static string SatDateLabel(bool satSigned) => satSigned ? "SAT 完成时间" : "发货时间";

    /// <summary>
    /// SAT 完成时间 / 发货时间：空白 → ""；合法日期 yyyy-MM-dd 或旧格式 yyyy-MM → Trim 后的值；其他 → 40000（文案随 satSigned）。
    /// 不限制早晚（可以是将来的日期）。
    /// </summary>
    public static string ParseSatDate(string? satDate, bool satSigned)
    {
        if (string.IsNullOrWhiteSpace(satDate)) return "";
        var s = satDate.Trim();
        if (s.Length == 10 && DateOnly.TryParseExact(s, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _)) return s;
        if (MonthRe.IsMatch(s)) return s;
        throw BizException.BadRequest($"{SatDateLabel(satSigned)}格式应为 yyyy-MM-dd");
    }

    /// <summary>
    /// 修改 SAT 信息被拒的原因（§3.5 第 5、6 步，按顺序）；可以修改返回 null。canEditSat 与接口校验共用。
    /// 工单不是 Voided，且当前用户是 Supervisor / 建单人 / 当前负责人；已退出的人不可以（即使他是建单人）。o 须带 Exits。
    /// </summary>
    public static BizException? SatEditDenied(WorkOrder o, CurrentUser user)
    {
        if (o.Status == OrderStatus.Voided) return BizException.Conflict("工单已作废，不能修改 SAT 信息");
        if (user.Role == Role.Supervisor) return null;
        if (OrderViewBuilder.IsFormer(o, user)) return BizException.Forbidden(OrderViewBuilder.FormerDenied);
        if (!OrderViewBuilder.IsOwner(o, user) && o.AssigneeId != user.Id)
            return BizException.Forbidden("只有建单人、负责工程师或主管可以修改 SAT 信息");
        return null;
    }
}
