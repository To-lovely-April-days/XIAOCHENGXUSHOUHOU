namespace Huotong.AfterSales.Api.Dtos;

/// <summary>v2.14 客户列表的一行</summary>
public class CustomerListItem
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public string ContactName { get; set; } = "";
    public int DeviceCount { get; set; }
    /// <summary>报修次数（这位销售给这家建过的工单，不算作废的）</summary>
    public int OrderCount { get; set; }
    /// <summary>还没闭环的工单数</summary>
    public int ActiveCount { get; set; }
    /// <summary>有收费确认等这位销售报价</summary>
    public bool ChargeTodo { get; set; }
    /// <summary>v2.18 这家客户是哪位销售的（总经理看全公司客户时用）</summary>
    public int OwnerId { get; set; }
    public string OwnerName { get; set; } = "";
    /// <summary>已经定价的工单金额合计</summary>
    public decimal ChargeTotal { get; set; }
}

public class CustomerDetailDto
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public string ContactName { get; set; } = "";
    public string ContactPhone { get; set; } = "";
    public string Address { get; set; } = "";
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    public string ProjectNo { get; set; } = "";
    public string Note { get; set; } = "";
    public bool? SatSigned { get; set; }
    public string SatDate { get; set; } = "";
    public List<DeviceItemDto> Devices { get; set; } = new();
    public int OrderCount { get; set; }
    /// <summary>已经定价的工单金额合计</summary>
    public decimal ChargeTotal { get; set; }
    /// <summary>有工单之后客户单位名称不能改（工单是按名称对上的）</summary>
    public bool NameLocked { get; set; }
    /// <summary>v2.18 只能看不能改（总经理）</summary>
    public bool ReadOnly { get; set; }
    public string OwnerName { get; set; } = "";
    public List<OrderListItem> Orders { get; set; } = new();
}

public class SaveCustomerRequest
{
    public string? Name { get; set; }
    public string? ContactName { get; set; }
    public string? ContactPhone { get; set; }
    public string? Address { get; set; }
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    public string? ProjectNo { get; set; }
    public string? Note { get; set; }
    public bool? SatSigned { get; set; }
    public string? SatDate { get; set; }
    public List<DeviceItem>? Devices { get; set; }
}

// ---------- v2.14 主管统计 ----------

public class StatsMonthDto
{
    public int Year { get; set; }
    public int Month { get; set; }
    /// <summary>是不是当前月（是的话不能再往后翻）</summary>
    public bool IsCurrent { get; set; }
    public StatsOverview Overview { get; set; } = new();
    public List<StatsPerson> People { get; set; } = new();
    /// <summary>v2.18 每位销售：提的工单、闭环、收费、客户数</summary>
    public List<StatsSales> Sales { get; set; } = new();
    public StatsCustomers Customers { get; set; } = new();
    public StatsCharge Charge { get; set; } = new();
}

public class StatsOverview
{
    /// <summary>本月新建的工单（不算作废的）</summary>
    public int Created { get; set; }
    public int CreatedPrev { get; set; }
    /// <summary>本月新建的里面已经闭环的</summary>
    public int Closed { get; set; }
    public int Active { get; set; }
    /// <summary>本月闭环的工单，从建单到闭环平均几天；没有闭环的为 null</summary>
    public double? AvgCloseDays { get; set; }
    public double? AvgCloseDaysPrev { get; set; }
    public int OnsiteMinutes { get; set; }
    public List<StatsWeek> Weeks { get; set; } = new();
    public int Onsite { get; set; }
    public int Remote { get; set; }
    public int Factory { get; set; }
}

public class StatsWeek
{
    public string Label { get; set; } = "";
    public int Count { get; set; }
    public bool Current { get; set; }
}

public class StatsPerson
{
    public UserBrief Engineer { get; set; } = new();
    /// <summary>本月新建、现在由他负责的工单</summary>
    public int Orders { get; set; }
    public int Closed { get; set; }
    public int Active { get; set; }
    public int Minutes { get; set; }
    public int TripDays { get; set; }
}

public class StatsCustomers
{
    public int Count { get; set; }
    /// <summary>第一次报修就在本月的</summary>
    public int NewCount { get; set; }
    /// <summary>本月报修两次以上的</summary>
    public int RepeatCount { get; set; }
    public List<StatsCustomerRow> Top { get; set; } = new();
}

public class StatsCustomerRow
{
    public string Name { get; set; } = "";
    public int Count { get; set; }
    public int Closed { get; set; }
    public int Active { get; set; }
    public string DeviceText { get; set; } = "";
}

public class StatsCharge
{
    /// <summary>本月新建的工单里已定价且大于 0 的金额合计</summary>
    public decimal Total { get; set; }
    public decimal TotalPrev { get; set; }
    public int ChargedCount { get; set; }
    public int FreeCount { get; set; }
    public int UnpricedCount { get; set; }
    public List<StatsChargeRow> Items { get; set; } = new();
}

public class StatsChargeRow
{
    public int OrderId { get; set; }
    public string OrderNo { get; set; } = "";
    public string CustomerName { get; set; } = "";
    public string DeviceText { get; set; } = "";
    /// <summary>null = 还没有金额</summary>
    public decimal? Amount { get; set; }
    /// <summary>走到哪一步，如「等销售报价」</summary>
    public string StepText { get; set; } = "";
    public DateTime? Time { get; set; }
    /// <summary>还没走完</summary>
    public bool Pending { get; set; }
}

public class StatsSales
{
    public UserBrief Sales { get; set; } = new();
    /// <summary>本月提的工单</summary>
    public int Orders { get; set; }
    public int Closed { get; set; }
    /// <summary>已定价且大于 0 的工单数、金额合计</summary>
    public int ChargedCount { get; set; }
    public decimal ChargeTotal { get; set; }
    /// <summary>本月提过工单的客户数</summary>
    public int Customers { get; set; }
}

// ---------- v2.18 总经理总览 ----------

public class BossHomeDto
{
    public UserDto User { get; set; } = new();
    public DateTime Now { get; set; }
    /// <summary>还没闭环的工单（待认领到待验收都算，不算作废）</summary>
    public int OpenCount { get; set; }
    public int UrgentCount { get; set; }
    public int OnSiteCount { get; set; }
    public int MonthCreated { get; set; }
    public decimal MonthCharge { get; set; }
    /// <summary>近 14 天每天新建的工单数，最后一个是今天</summary>
    public List<int> Daily { get; set; } = new();
    public List<BossAttentionDto> Attention { get; set; } = new();
    public List<TimelineRowDto> Timeline { get; set; } = new();
}

public class BossAttentionDto
{
    public int OrderId { get; set; }
    public string CustomerName { get; set; } = "";
    public bool Urgent { get; set; }
    /// <summary>第一行：设备、销售或负责人</summary>
    public string Line { get; set; } = "";
    /// <summary>第二行：拖在哪、拖了多久</summary>
    public string Text { get; set; } = "";
    public DateTime? Time { get; set; }
    /// <summary>圆点颜色：r 红 / a 橙</summary>
    public string Dot { get; set; } = "a";
}
