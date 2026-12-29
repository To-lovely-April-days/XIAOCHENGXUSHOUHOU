namespace Huotong.AfterSales.Api.Domain;

/// <summary>v2.18 Boss：总经理，全公司的工单、客户、统计都能看，但只看不操作</summary>
/// <summary>v2.20 Assistant：总经理助理，只管人和工时：审批注册、分配岗位部门、看工时、导出；不碰工单</summary>
public enum Role { Engineer, Sales, Supervisor, Boss, Assistant }

/// <summary>
/// v1.7 岗位（显示用的角色）。权限判断仍然只看 Role：
/// Engineer → Role.Engineer；Sales / SalesManager → Role.Sales；Supervisor / Admin → Role.Supervisor。
/// 销售主管比销售多看到「所有销售建的工单」；管理员岗位自带管理员权限（Employee.IsAdmin）。
/// </summary>
public enum Position { Engineer, Sales, SalesManager, Supervisor, Admin, GeneralManager, Assistant }

public static class Positions
{
    public static Role ToRole(Position p) => p switch
    {
        Position.Engineer => Role.Engineer,
        Position.Sales or Position.SalesManager => Role.Sales,
        Position.GeneralManager => Role.Boss,
        Position.Assistant => Role.Assistant,
        _ => Role.Supervisor
    };

    public static Position FromRole(Role r) => r switch
    {
        Role.Engineer => Position.Engineer,
        Role.Sales => Position.Sales,
        Role.Boss => Position.GeneralManager,
        Role.Assistant => Position.Assistant,
        _ => Position.Supervisor
    };

    /// <summary>v2.20 总经理助理在小程序里能分给别人的岗位：只有这四个普通岗位（管理员 / 总经理 / 助理要去电脑后台）</summary>
    public static readonly Position[] Basic = { Position.Engineer, Position.Sales, Position.SalesManager, Position.Supervisor };

    public static string Name(Position p) => p switch
    {
        Position.Engineer => "售后工程师",
        Position.Sales => "销售",
        Position.SalesManager => "销售主管",
        Position.Supervisor => "售后主管",
        Position.Admin => "管理员",
        Position.GeneralManager => "总经理",
        Position.Assistant => "总经理助理",
        _ => p.ToString()
    };
}

/// <summary>v1.7 固定的部门清单</summary>
public static class Departments
{
    public static readonly string[] All = { "售后部门", "销售部门", "软件部门", "总经办" };
}

/// <summary>v1.5 小程序注册申请的状态</summary>
public enum RegistrationStatus { Pending, Approved, Rejected }

public enum OrderStatus { Pending, Accepted, InProgress, OnHold, Submitted, Closed, Voided }

public enum OrderSource { SalesReferral, CustomerDirect, Inspection, ReturnLogistics }

/// <summary>
/// v2.4 工单种类（落库）。Repair = 维修工单（原有的）；Install = 安装调试工单：客户现场安装调试，不收费，
/// 售后自己建单、建完直接由本人负责（主管建单时指定一位工程师），不进接单大厅，工程师不能转交。
/// 声明顺序必须是 Repair 在最前（CLR 默认值 = 旧数据）。
/// </summary>
public enum OrderKind { Repair, Install }

public enum ProblemType { Fault, Complaint, Return, Consult }

public enum Urgency { Urgent, Normal, Consult }

public enum ServiceType { Onsite, Remote, Factory }

public enum PunchKind { Arrive, Leave }

public enum RunStatus { Normal, Observe, NotRecovered }

public enum IssueType { MissingPunch, DistanceAbnormal }

public enum FileCategory { OrderPhoto, PunchPhoto, ProcessPhoto, Signature, Avatar, FactoryReceivePhoto, FactoryShipPhoto, FactorySignPhoto, Attachment }

/// <summary>文件大类（v1.2，不落库）：由 MimeType 推导</summary>
public enum FileKind { Image, Video, Document }

/// <summary>暂停原因类型（v1.1）</summary>
public enum HoldReasonType { WaitCustomer, WaitParts, WaitThirdParty, Other }

/// <summary>工程师发起、需主管审批的申请类型</summary>
/// <summary>EditDevice（v2.29）= 修改设备资料的申请；SupplementPunch（v2.32）= 工程师自己申请补卡。只能往后加，不能调顺序</summary>
public enum OrderRequestType { Hold, AddAssistant, Escalate, EditDevice, DeleteOrder, SupplementPunch }

public enum RequestStatus { Pending, Approved, Rejected, Cancelled }

/// <summary>返厂节点；Repairing 为隐含节点，不落库</summary>
public enum FactoryNode { CustomerShipped, FactoryReceived, Repairing, ShippedBack, CustomerSigned }

public enum ParticipantRole { Lead, Assistant, Former }

/// <summary>状态记录类别；库中 null = Status</summary>
/// <remarks>AttachmentPrivate（受限附件的记录）与 Price 一样不返回给 Engineer</remarks>
/// <remarks>Info（v1.3）= 资料修改（SAT 信息），所有角色可见</remarks>
/// <summary>
/// v2.2 收费确认走到哪一步（落库）。Quoting 等销售报价 → DirectorReview 等销售总监审核 → SupervisorConfirm 等售后主管确认 → Confirmed；
/// Free = 不收费（工程师判断，或销售报价时改成不收费）。前三个是「进行中」，期间工程师不能开始处理 / 到场打卡 / 提交完工。
/// </summary>
public enum ChargeStatus { Quoting, DirectorReview, SupervisorConfirm, Confirmed, Free }

public enum LogKind { Status, Price, Hold, Assist, Factory, Attachment, AttachmentPrivate, Info }

/// <summary>
/// 附件类别（v1.3，落库）。声明顺序必须是 Other 在最前（CLR 默认值 = 「其他」）；展示顺序见 AttachmentRules.TypeOrder。
/// </summary>
/// <summary>
/// v1.9：维修登记表拆成「现场」和「返厂」两类。RepairForm 只为兼容旧客户端保留：
/// 收到它时按工单的服务方式落到 OnsiteRepairForm / FactoryRepairForm，库里不再新存这个值。
/// </summary>
public enum AttachmentType { Other, Sat, RepairForm, OnsiteRepairForm, FactoryRepairForm, DeliveryNote, AcceptanceReport }

/// <summary>转交状态（v1.3，落库）</summary>
public enum TransferStatus { Pending, Accepted, Rejected, Cancelled, Expired }

/// <summary>退出方式（v1.3，落库）：转交出去 / 被主管改派</summary>
public enum ExitVia { Transfer, Reassign }

/// <summary>工单动作（状态机输入）</summary>
public enum OrderAction { Claim, Assign, Reassign, Start, FirstArrive, Complete, Void, Hold, Resume, Reject, Close }

public static class EnumText
{
    public static string RoleName(Role r) => r switch
    {
        Role.Engineer => "售后工程师",
        Role.Sales => "销售",
        Role.Supervisor => "售后主管",
        Role.Boss => "总经理",
        _ => r.ToString()
    };

    public static string Status(OrderStatus s) => s switch
    {
        OrderStatus.Pending => "待认领",
        OrderStatus.Accepted => "待启动",
        OrderStatus.InProgress => "处理中",
        OrderStatus.OnHold => "暂停搁置",
        OrderStatus.Submitted => "待验收",
        OrderStatus.Closed => "已闭环",
        OrderStatus.Voided => "已作废",
        _ => s.ToString()
    };

    public static string Service(ServiceType s) => s switch
    {
        ServiceType.Onsite => "现场",
        ServiceType.Remote => "远程",
        ServiceType.Factory => "返厂",
        _ => s.ToString()
    };

    public static string UrgencyName(Urgency u) => u switch
    {
        Urgency.Urgent => "紧急",
        Urgency.Normal => "一般",
        Urgency.Consult => "咨询",
        _ => u.ToString()
    };

    public static string Source(OrderSource s) => s switch
    {
        OrderSource.SalesReferral => "销售转报",
        OrderSource.CustomerDirect => "客户直联",
        OrderSource.Inspection => "现场巡检",
        OrderSource.ReturnLogistics => "退货物流",
        _ => s.ToString()
    };

    public static string Problem(ProblemType p) => p switch
    {
        ProblemType.Fault => "设备故障",
        ProblemType.Complaint => "客诉投诉",
        ProblemType.Return => "退回返修",
        ProblemType.Consult => "咨询指导",
        _ => p.ToString()
    };

    public static string Run(RunStatus r) => r switch
    {
        RunStatus.Normal => "正常",
        RunStatus.Observe => "待观察",
        RunStatus.NotRecovered => "未恢复",
        _ => r.ToString()
    };

    public static string Kind(PunchKind k) => k == PunchKind.Arrive ? "到场" : "离场";

    public static string HoldReason(HoldReasonType t) => t switch
    {
        HoldReasonType.WaitCustomer => "等客户",
        HoldReasonType.WaitParts => "等备件",
        HoldReasonType.WaitThirdParty => "等第三方",
        HoldReasonType.Other => "其他",
        _ => t.ToString()
    };

    public static string Factory(FactoryNode n) => n switch
    {
        FactoryNode.CustomerShipped => "客户寄出",
        FactoryNode.FactoryReceived => "工厂收货",
        FactoryNode.Repairing => "检测/维修",
        FactoryNode.ShippedBack => "寄回客户",
        FactoryNode.CustomerSigned => "客户签收",
        _ => n.ToString()
    };

    public static string Participant(ParticipantRole r) => r switch
    {
        ParticipantRole.Lead => "负责人",
        ParticipantRole.Assistant => "协助人",
        ParticipantRole.Former => "已退出",
        _ => r.ToString()
    };

    public static string RequestStatusName(RequestStatus s) => s switch
    {
        RequestStatus.Pending => "待审批",
        RequestStatus.Approved => "已同意",
        RequestStatus.Rejected => "已驳回",
        RequestStatus.Cancelled => "已撤销",
        _ => s.ToString()
    };

    /// <summary>附件类别的完整标题（分组标题、上传时的选项）；全系统唯一，两个前端的 enums.js 逐字一致</summary>
    public static string Kind(OrderKind k) => k == OrderKind.Install ? "安装调试" : "维修";

    public static string AttachmentLabel(AttachmentType t) => t switch
    {
        AttachmentType.Sat => "SAT 验收单（签字版）",
        AttachmentType.RepairForm => "现场维修登记表/返厂维修登记表（签字版）",
        AttachmentType.OnsiteRepairForm => "现场维修登记表（签字版）",
        AttachmentType.FactoryRepairForm => "返厂维修登记表（签字版）",
        AttachmentType.DeliveryNote => "送货单",
        AttachmentType.AcceptanceReport => "验收报告（客户签字版）",
        AttachmentType.Other => "设备照片、沟通记录及其他附件",
        _ => t.ToString()
    };

    /// <summary>附件类别的短标题（标签、表格列、状态记录）</summary>
    public static string AttachmentShort(AttachmentType t) => t switch
    {
        AttachmentType.Sat => "SAT 验收单",
        AttachmentType.RepairForm => "维修登记表",
        AttachmentType.OnsiteRepairForm => "现场维修登记表",
        AttachmentType.FactoryRepairForm => "返厂维修登记表",
        AttachmentType.DeliveryNote => "送货单",
        AttachmentType.AcceptanceReport => "验收报告",
        AttachmentType.Other => "其他附件",
        _ => t.ToString()
    };

    public static string TransferStatusName(TransferStatus s) => s switch
    {
        TransferStatus.Pending => "待确认",
        TransferStatus.Accepted => "已接手",
        TransferStatus.Rejected => "已拒绝",
        TransferStatus.Cancelled => "已撤回",
        TransferStatus.Expired => "已失效",
        _ => s.ToString()
    };

    /// <summary>退出方式的文字：已转交 / 已改派</summary>
    public static string ExitText(ExitVia v) => v switch
    {
        ExitVia.Transfer => "已转交",
        ExitVia.Reassign => "已改派",
        _ => v.ToString()
    };

    /// <summary>暂停原因文字（全系统唯一规则）：Other / 无类型 → 只用说明（空则「其他」）；其余 → 类型中文[：说明]</summary>
    public static string HoldText(HoldReasonType? type, string? note)
    {
        var n = string.IsNullOrWhiteSpace(note) ? null : note.Trim();
        if (type == null || type == HoldReasonType.Other) return n ?? "其他";
        return n == null ? HoldReason(type.Value) : $"{HoldReason(type.Value)}：{n}";
    }

    /// <summary>金额文字：0 → 保内免费；整数 → ¥1,800；非整数 → ¥1,800.50</summary>
    public static string Money(decimal x)
    {
        if (x == 0) return "保内免费";
        var inv = System.Globalization.CultureInfo.InvariantCulture;
        return x == decimal.Truncate(x) ? "¥" + x.ToString("#,##0", inv) : "¥" + x.ToString("#,##0.00", inv);
    }

    /// <summary>返厂进度文字：取最靠后的已记录节点</summary>
    public static string FactoryText(IEnumerable<FactoryNode> recorded)
    {
        var set = recorded.ToHashSet();
        if (set.Contains(FactoryNode.CustomerSigned)) return "客户已签收";
        if (set.Contains(FactoryNode.ShippedBack)) return "已寄回客户";
        if (set.Contains(FactoryNode.FactoryReceived)) return "检测/维修中";
        if (set.Contains(FactoryNode.CustomerShipped)) return "客户已寄出";
        return "待客户寄出";
    }
}
