using ClosedXML.Excel;
using Huotong.AfterSales.Api.Domain;

namespace Huotong.AfterSales.Api.Services;

/// <summary>
/// v2.20 导出的 Excel 里，除了原始数据，前面再放几张算好的统计表：
///   工时表：汇总 / 每日统计 / 按客户 / 异常 / 原始打卡明细
///   工单台账：总览 / 按工程师 / 按建单人 / 按客户 / 收费明细 / 原始台账
/// 统计只用导出当时已经查出来的那批数据算，所以和最后一张原始表永远对得上。
/// </summary>
public partial class AdminService
{
    public const string RawHoursSheet = "原始打卡明细";
    public const string RawOrdersSheet = "原始台账";

    /// <summary>一次到场（到场—离场配成一对）</summary>
    private sealed record HourStat(string Engineer, DateTime Date, string OrderNo, string Customer, int Minutes,
        bool Supplement, bool Missing, string Reason, bool OutOfRange, DateTime Arrive, DateTime? Leave);

    private sealed record OrderStat(WorkOrder O, int Minutes, OrderCharge? Charge);

    private static IXLWorksheet StatSheet(XLWorkbook wb, string name, params string[] headers)
    {
        var ws = wb.AddWorksheet(name);
        WriteHeader(ws, headers);
        return ws;
    }

    private static void Fit(IXLWorksheet ws) => ws.Columns().AdjustToContents(1, 200, 8, 40);

    private static void BoldRow(IXLWorksheet ws, int row)
    {
        ws.Row(row).Style.Font.Bold = true;
    }

    // ---------------- 工时表 ----------------

    private static void AddHoursStats(XLWorkbook wb, int year, int month, List<HourStat> rows)
    {
        // 1. 汇总：每个工程师一行
        var sum = StatSheet(wb, "汇总", "工程师", "本月工时(小时)", "出差天数", "到场次数", "工单数", "补录次数", "缺卡次数", "日均工时(小时)");
        var r = 2;
        var byEngineer = rows.GroupBy(x => x.Engineer).OrderByDescending(g => g.Sum(x => x.Minutes)).ThenBy(g => g.Key).ToList();
        foreach (var g in byEngineer)
        {
            var days = g.Select(x => x.Date.Date).Distinct().Count();
            var minutes = g.Sum(x => x.Minutes);
            WriteRow(sum, r++, new object?[]
            {
                g.Key, TimeText.Hours1(minutes), days, g.Count(), g.Select(x => x.OrderNo).Distinct().Count(),
                g.Count(x => x.Supplement), g.Count(x => x.Missing), days == 0 ? 0d : TimeText.Hours1(minutes / days)
            });
        }
        if (rows.Count > 0)
        {
            var allDays = rows.Select(x => (x.Engineer, x.Date.Date)).Distinct().Count();
            var all = rows.Sum(x => x.Minutes);
            WriteRow(sum, r, new object?[]
            {
                "合计", TimeText.Hours1(all), allDays, rows.Count, rows.Select(x => x.OrderNo).Distinct().Count(),
                rows.Count(x => x.Supplement), rows.Count(x => x.Missing), allDays == 0 ? 0d : TimeText.Hours1(all / allDays)
            });
            BoldRow(sum, r);
        }
        sum.Column(2).Style.NumberFormat.Format = "0.0";
        sum.Column(8).Style.NumberFormat.Format = "0.0";
        Fit(sum);

        // 2. 每日统计：人 × 日
        var dim = DateTime.DaysInMonth(year, month);
        var headers = new List<string> { "工程师" };
        for (var d = 1; d <= dim; d++) headers.Add($"{d}日");
        headers.Add("合计(小时)");
        var daily = StatSheet(wb, "每日统计", headers.ToArray());
        r = 2;
        foreach (var g in byEngineer)
        {
            var values = new object?[dim + 2];
            values[0] = g.Key;
            for (var d = 1; d <= dim; d++)
            {
                var m = g.Where(x => x.Date.Day == d).Sum(x => x.Minutes);
                values[d] = m > 0 ? TimeText.Hours1(m) : null;
            }
            values[dim + 1] = TimeText.Hours1(g.Sum(x => x.Minutes));
            WriteRow(daily, r++, values);
        }
        if (rows.Count > 0)
        {
            var values = new object?[dim + 2];
            values[0] = "合计";
            for (var d = 1; d <= dim; d++)
            {
                var m = rows.Where(x => x.Date.Day == d).Sum(x => x.Minutes);
                values[d] = m > 0 ? TimeText.Hours1(m) : null;
            }
            values[dim + 1] = TimeText.Hours1(rows.Sum(x => x.Minutes));
            WriteRow(daily, r, values);
            BoldRow(daily, r);
        }
        daily.Range(2, 2, Math.Max(2, r), dim + 2).Style.NumberFormat.Format = "0.0";
        daily.SheetView.FreezeColumns(1);
        daily.Columns().AdjustToContents(1, 200, 5, 20);

        // 3. 按客户
        var cust = StatSheet(wb, "按客户", "客户", "到场人次", "到场天数", "工时(小时)", "工单数");
        r = 2;
        foreach (var g in rows.GroupBy(x => x.Customer).OrderByDescending(g => g.Sum(x => x.Minutes)).ThenBy(g => g.Key))
        {
            WriteRow(cust, r++, new object?[]
            {
                g.Key, g.Count(), g.Select(x => x.Date.Date).Distinct().Count(), TimeText.Hours1(g.Sum(x => x.Minutes)),
                g.Select(x => x.OrderNo).Distinct().Count()
            });
        }
        cust.Column(4).Style.NumberFormat.Format = "0.0";
        Fit(cust);

        // 4. 异常：缺离场卡 / 主管补录 / 距离异常
        var bad = StatSheet(wb, "异常", "类型", "工程师", "日期", "客户", "工单号", "到场", "离场", "说明");
        r = 2;
        foreach (var x in rows.OrderBy(x => x.Date).ThenBy(x => x.Engineer))
        {
            var kinds = new List<(string Kind, string Note)>();
            if (x.Missing) kinds.Add(("缺离场卡", "当天没计工时，需要售后主管补录"));
            if (x.Supplement) kinds.Add(("主管补录", x.Reason));
            if (x.OutOfRange) kinds.Add(("距离异常", "打卡位置离客户超过 1 公里"));
            foreach (var k in kinds)
            {
                WriteRow(bad, r++, new object?[]
                {
                    k.Kind, x.Engineer, x.Date.ToString("yyyy-MM-dd"), x.Customer, x.OrderNo,
                    x.Arrive.ToString("HH:mm"), x.Leave?.ToString("HH:mm") ?? "", k.Note
                });
            }
        }
        Fit(bad);
    }

    // ---------------- 工单台账 ----------------

    private static string ChargeText(OrderStat s)
    {
        if (s.Charge != null)
        {
            return s.Charge.Status switch
            {
                ChargeStatus.Quoting => "等销售报价",
                ChargeStatus.DirectorReview => "等销售总监审核",
                ChargeStatus.SupervisorConfirm => "等售后主管确认",
                ChargeStatus.Confirmed => "已确认收费",
                ChargeStatus.Free => "不收费",
                _ => s.Charge.Status.ToString()
            };
        }
        return s.O.PriceSet ? (s.O.Price > 0 ? "已定价" : "保内免费") : "未定价";
    }

    private static double? CloseDays(WorkOrder o) =>
        o.Status == OrderStatus.Closed && o.ClosedAt != null ? Math.Round((o.ClosedAt.Value - o.CreatedAt).TotalDays, 1, MidpointRounding.AwayFromZero) : null;

    private static double AvgCloseDays(IEnumerable<OrderStat> list)
    {
        var days = list.Select(x => CloseDays(x.O)).Where(d => d != null).Select(d => d!.Value).ToList();
        return days.Count == 0 ? 0d : Math.Round(days.Average(), 1, MidpointRounding.AwayFromZero);
    }

    private static double Money(IEnumerable<OrderStat> list) => (double)list.Where(x => x.O.PriceSet).Sum(x => x.O.Price);

    private static void AddOrderStats(XLWorkbook wb, List<OrderStat> rows, DateOnly? from, DateOnly? to)
    {
        // 1. 总览
        var ov = wb.AddWorksheet("总览");
        var r = 1;
        void Head(string text)
        {
            r++;
            ov.Cell(r, 1).Value = text;
            ov.Cell(r, 2).Value = "数量";
            ov.Range(r, 1, r, 2).Style.Font.Bold = true;
            ov.Range(r, 1, r, 2).Style.Fill.BackgroundColor = XLColor.FromHtml("#F0F0EE");
            r++;
        }
        void Line(string k, object? v)
        {
            ov.Cell(r, 1).Value = k;
            WriteRow(ov, r, new object?[] { k, v });
            r++;
        }
        ov.Cell(1, 1).Value = "统计范围（建单日期）";
        ov.Cell(1, 2).Value = (from?.ToString("yyyy-MM-dd") ?? "最早") + " 至 " + (to?.ToString("yyyy-MM-dd") ?? "今天");
        ov.Row(1).Style.Font.Bold = true;

        var closed = rows.Where(x => x.O.Status == OrderStatus.Closed).ToList();
        Head("整体");
        Line("建单数", rows.Count);
        Line("已闭环", closed.Count);
        Line("闭环率", rows.Count == 0 ? "—" : (closed.Count * 100d / rows.Count).ToString("0.0", System.Globalization.CultureInfo.InvariantCulture) + "%");
        Line("还没闭环", rows.Count - closed.Count);
        Line("平均闭环天数", AvgCloseDays(rows));
        Line("现场总工时(小时)", TimeText.Hours1(rows.Sum(x => x.Minutes)));
        Line("已定价", rows.Count(x => x.O.PriceSet));
        Line("收费单数", rows.Count(x => x.O.PriceSet && x.O.Price > 0));
        Line("收费金额合计", Money(rows));
        Line("保内免费单数", rows.Count(x => x.O.PriceSet && x.O.Price == 0));

        Head("按状态");
        foreach (var g in rows.GroupBy(x => x.O.Status).OrderBy(g => g.Key)) Line(EnumText.Status(g.Key), g.Count());
        Head("按维修类型");
        foreach (var g in rows.GroupBy(x => x.O.ServiceType).OrderBy(g => g.Key)) Line(EnumText.Service(g.Key), g.Count());
        Head("按工单种类");
        foreach (var g in rows.GroupBy(x => x.O.Kind).OrderBy(g => g.Key)) Line(EnumText.Kind(g.Key), g.Count());
        Fit(ov);

        // 2. 按工程师（负责人）
        var eng = StatSheet(wb, "按工程师", "负责人", "工单数", "已闭环", "还没闭环", "现场工时(小时)", "平均闭环天数");
        r = 2;
        foreach (var g in rows.GroupBy(x => x.O.Assignee?.Name ?? "（还没人接）").OrderByDescending(g => g.Count()).ThenBy(g => g.Key))
        {
            var c = g.Count(x => x.O.Status == OrderStatus.Closed);
            WriteRow(eng, r++, new object?[] { g.Key, g.Count(), c, g.Count() - c, TimeText.Hours1(g.Sum(x => x.Minutes)), AvgCloseDays(g) });
        }
        eng.Column(5).Style.NumberFormat.Format = "0.0";
        eng.Column(6).Style.NumberFormat.Format = "0.0";
        Fit(eng);

        // 3. 按建单人（销售提的单最多，所以这张表也是「按销售」）
        var sales = StatSheet(wb, "按建单人", "建单人", "建单数", "已闭环", "收费单数", "收费金额");
        r = 2;
        foreach (var g in rows.GroupBy(x => x.O.Creator?.Name ?? "").OrderByDescending(g => g.Count()).ThenBy(g => g.Key))
        {
            WriteRow(sales, r++, new object?[]
            {
                g.Key, g.Count(), g.Count(x => x.O.Status == OrderStatus.Closed), g.Count(x => x.O.PriceSet && x.O.Price > 0), Money(g)
            });
        }
        sales.Column(5).Style.NumberFormat.Format = "#,##0.00";
        Fit(sales);

        // 4. 按客户
        var cust = StatSheet(wb, "按客户", "客户", "工单数", "已闭环", "现场工时(小时)", "收费金额", "最近一次建单");
        r = 2;
        foreach (var g in rows.GroupBy(x => x.O.CustomerName).OrderByDescending(g => g.Count()).ThenBy(g => g.Key))
        {
            WriteRow(cust, r++, new object?[]
            {
                g.Key, g.Count(), g.Count(x => x.O.Status == OrderStatus.Closed), TimeText.Hours1(g.Sum(x => x.Minutes)), Money(g),
                g.Max(x => x.O.CreatedAt).ToString("yyyy-MM-dd")
            });
        }
        cust.Column(4).Style.NumberFormat.Format = "0.0";
        cust.Column(5).Style.NumberFormat.Format = "#,##0.00";
        Fit(cust);

        // 5. 收费明细：走过收费确认的，或者已经定了价要收钱的
        var fee = StatSheet(wb, "收费明细", "工单号", "客户", "负责人", "报价销售", "金额", "收费进度", "建单时间");
        r = 2;
        foreach (var x in rows.Where(x => (x.Charge != null && x.Charge.Status != ChargeStatus.Free) || (x.O.PriceSet && x.O.Price > 0)).OrderBy(x => x.O.CreatedAt))
        {
            var amount = x.O.PriceSet ? (double)x.O.Price : x.Charge?.Amount == null ? (double?)null : (double)x.Charge.Amount.Value;
            WriteRow(fee, r++, new object?[]
            {
                x.O.OrderNo, x.O.CustomerName, x.O.Assignee?.Name ?? "", x.Charge?.Sales?.Name ?? "", amount, ChargeText(x),
                x.O.CreatedAt.ToString("yyyy-MM-dd HH:mm")
            });
        }
        fee.Column(5).Style.NumberFormat.Format = "#,##0.00";
        Fit(fee);
    }
}
