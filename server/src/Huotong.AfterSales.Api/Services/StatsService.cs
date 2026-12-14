using Huotong.AfterSales.Api.Data;
using Huotong.AfterSales.Api.Domain;
using Huotong.AfterSales.Api.Dtos;
using Microsoft.EntityFrameworkCore;

namespace Huotong.AfterSales.Api.Services;

/// <summary>
/// v2.14 主管统计（小程序「统计」页）：按月看工单、人员、客户、收费。
/// 口径：以「本月新建、没作废」的工单为准；平均闭环用时看本月闭环的工单；现场工时沿用工时页的算法（已配对的到场 / 离场）。
/// </summary>
public class StatsService
{
    private readonly AppDbContext _db;
    private readonly IClock _clock;
    private readonly OrderViewBuilder _view;
    private readonly HoursService _hours;

    public StatsService(AppDbContext db, IClock clock, OrderViewBuilder view, HoursService hours)
    {
        _db = db;
        _clock = clock;
        _view = view;
        _hours = hours;
    }

    private static double? AvgDays(IEnumerable<WorkOrder> closed)
    {
        var list = closed.Where(o => o.ClosedAt != null).Select(o => (o.ClosedAt!.Value - o.CreatedAt).TotalDays).ToList();
        return list.Count == 0 ? null : Math.Round(list.Average(), 1);
    }

    public async Task<StatsMonthDto> Month(int? year, int? month)
    {
        var now = _clock.Now;
        var y = year ?? now.Year;
        var m = month ?? now.Month;
        if (y < 2020 || y > now.Year + 1 || m < 1 || m > 12) throw BizException.BadRequest("月份不正确");
        var start = new DateTime(y, m, 1);
        var end = start.AddMonths(1);
        var prevStart = start.AddMonths(-1);

        var all = await _db.Orders.AsNoTracking().Where(o => o.Status != OrderStatus.Voided).ToListAsync();
        var created = all.Where(o => o.CreatedAt >= start && o.CreatedAt < end).ToList();
        var createdPrev = all.Where(o => o.CreatedAt >= prevStart && o.CreatedAt < start).ToList();

        // ---- 概览 ----
        var days = DateTime.DaysInMonth(y, m);
        var weeks = new List<StatsWeek>();
        for (var i = 0; i < 4; i++)
        {
            var from = start.AddDays(i * 7);
            var to = i == 3 ? end : start.AddDays((i + 1) * 7);
            weeks.Add(new StatsWeek
            {
                Label = $"{from.Day}–{(i == 3 ? days : from.Day + 6)} 日",
                Count = created.Count(o => o.CreatedAt >= from && o.CreatedAt < to),
                Current = now >= from && now < to
            });
        }

        var engineers = await _db.Employees.AsNoTracking().Include(e => e.AvatarFile).InScope(_db)
            .Where(e => e.Role == Role.Engineer && e.Enabled).OrderBy(e => e.Id).ToListAsync();
        var people = new List<StatsPerson>();
        foreach (var e in engineers)
        {
            var hours = await _hours.Month(e.Id, y, m);
            var mine = created.Where(o => o.AssigneeId == e.Id).ToList();
            people.Add(new StatsPerson
            {
                Engineer = _view.Brief(e), Orders = mine.Count,
                Closed = mine.Count(o => o.Status == OrderStatus.Closed), Active = mine.Count(o => o.Status != OrderStatus.Closed),
                Minutes = hours.TotalMinutes, TripDays = hours.TripDays
            });
        }
        people = people.OrderByDescending(p => p.Orders).ThenByDescending(p => p.Minutes).ThenBy(p => p.Engineer.Id).ToList();

        var overview = new StatsOverview
        {
            Created = created.Count, CreatedPrev = createdPrev.Count,
            Closed = created.Count(o => o.Status == OrderStatus.Closed), Active = created.Count(o => o.Status != OrderStatus.Closed),
            AvgCloseDays = AvgDays(all.Where(o => o.ClosedAt >= start && o.ClosedAt < end)),
            AvgCloseDaysPrev = AvgDays(all.Where(o => o.ClosedAt >= prevStart && o.ClosedAt < start)),
            OnsiteMinutes = people.Sum(p => p.Minutes), Weeks = weeks,
            Onsite = created.Count(o => o.ServiceType == ServiceType.Onsite),
            Remote = created.Count(o => o.ServiceType == ServiceType.Remote),
            Factory = created.Count(o => o.ServiceType == ServiceType.Factory)
        };

        // ---- 销售 ----
        var salesPeople = await _db.Employees.AsNoTracking().Include(e => e.AvatarFile).InScope(_db)
            .Where(e => e.Role == Role.Sales && e.Enabled).OrderBy(e => e.Id).ToListAsync();
        var sales = salesPeople.Select(e =>
        {
            var mine = created.Where(o => o.SalesId == e.Id).ToList();
            return new StatsSales
            {
                Sales = _view.Brief(e), Orders = mine.Count, Closed = mine.Count(o => o.Status == OrderStatus.Closed),
                ChargedCount = mine.Count(o => o.PriceSet && o.Price > 0),
                ChargeTotal = mine.Where(o => o.PriceSet && o.Price > 0).Sum(o => o.Price),
                Customers = mine.Select(o => o.CustomerName.Trim()).Distinct().Count()
            };
        }).OrderByDescending(x => x.Orders).ThenByDescending(x => x.ChargeTotal).ThenBy(x => x.Sales.Id).ToList();

        // ---- 客户 ----
        var firstSeen = all.GroupBy(o => o.CustomerName.Trim()).ToDictionary(g => g.Key, g => g.Min(o => o.CreatedAt));
        var groups = created.GroupBy(o => o.CustomerName.Trim()).ToList();
        var customers = new StatsCustomers
        {
            Count = groups.Count,
            NewCount = groups.Count(g => firstSeen[g.Key] >= start),
            RepeatCount = groups.Count(g => g.Count() >= 2),
            Top = groups.OrderByDescending(g => g.Count()).ThenBy(g => g.Key).Take(10).Select(g => new StatsCustomerRow
            {
                Name = g.Key, Count = g.Count(),
                Closed = g.Count(o => o.Status == OrderStatus.Closed), Active = g.Count(o => o.Status != OrderStatus.Closed),
                DeviceText = g.OrderByDescending(o => o.CreatedAt).First().DeviceText
            }).ToList()
        };

        // ---- 收费 ----
        var ids = created.Select(o => o.Id).ToList();
        var charges = (await _db.OrderCharges.AsNoTracking().Where(c => ids.Contains(c.OrderId)).ToListAsync())
            .GroupBy(c => c.OrderId).ToDictionary(g => g.Key, g => g.OrderByDescending(c => c.Id).First());
        var rows = new List<StatsChargeRow>();
        foreach (var o in created)
        {
            var c = charges.GetValueOrDefault(o.Id);
            if (c == null && !(o.PriceSet && o.Price > 0)) continue;
            var row = new StatsChargeRow { OrderId = o.Id, OrderNo = o.OrderNo, CustomerName = o.CustomerName, DeviceText = o.DeviceText };
            if (c == null)
            {
                row.Amount = o.Price; row.StepText = "已定价"; row.Time = o.PriceSetAt;
            }
            else
            {
                row.Amount = c.Amount ?? (o.PriceSet ? o.Price : null);
                (row.StepText, row.Time, row.Pending) = c.Status switch
                {
                    ChargeStatus.Quoting => ("等销售报价", (DateTime?)c.CreatedAt, true),
                    ChargeStatus.DirectorReview => ("销售已报价，等销售总监审核", c.QuotedAt, true),
                    ChargeStatus.SupervisorConfirm => ("销售总监已审核，等售后主管确认", c.ReviewedAt, true),
                    ChargeStatus.Confirmed => ("售后主管已确认", c.ConfirmedAt, false),
                    _ => ("不收费", c.FreeAt, false)
                };
                if (c.Status == ChargeStatus.Free) row.Amount = 0;
            }
            rows.Add(row);
        }
        var charge = new StatsCharge
        {
            Total = created.Where(o => o.PriceSet && o.Price > 0).Sum(o => o.Price),
            TotalPrev = createdPrev.Where(o => o.PriceSet && o.Price > 0).Sum(o => o.Price),
            ChargedCount = created.Count(o => o.PriceSet && o.Price > 0),
            FreeCount = created.Count(o => o.PriceSet && o.Price == 0),
            UnpricedCount = created.Count(o => !o.PriceSet),
            Items = rows.OrderByDescending(r => r.Pending).ThenByDescending(r => r.Time ?? DateTime.MinValue).Take(50).ToList()
        };

        return new StatsMonthDto
        {
            Year = y, Month = m, IsCurrent = y == now.Year && m == now.Month,
            Overview = overview, People = people, Sales = sales, Customers = customers, Charge = charge
        };
    }
}
