using Huotong.AfterSales.Api.Data;
using Huotong.AfterSales.Api.Domain;
using Microsoft.EntityFrameworkCore;

namespace Huotong.AfterSales.Api.Services;

/// <summary>
/// v2.31 没人处理就再提醒：一件事停在某个人手上满 3 天就再提醒一次，之后每 3 天一次，直到它走到下一环节。
/// 每件事记一行（ReviewReminder），不在「等处理」名单里了就删掉；同一件事重新回到这一环节时重新计时。
/// </summary>
public static class ReviewReminders
{
    public static readonly TimeSpan Every = TimeSpan.FromDays(3);

    /// <param name="Key">哪件事、停在哪一环节</param>
    /// <param name="Since">什么时候到这一环节的；null = 没记时间（被退回的），从第一次看到时算起</param>
    public record Item(string Key, DateTime? Since, Func<int, Task> Send);

    /// <summary>scope 相同的一批一起核对。先记下「提醒过了」再发，发送失败不会反复轰炸</summary>
    public static async Task<int> Run(AppDbContext db, string scope, IReadOnlyList<Item> items, DateTime now)
    {
        var rows = (await db.ReviewReminders.Where(r => r.Scope == scope).ToListAsync()).ToDictionary(r => r.Key);
        var keys = items.Select(i => i.Key).ToHashSet();
        db.ReviewReminders.RemoveRange(rows.Values.Where(r => !keys.Contains(r.Key)));
        var due = new List<(Item Item, int Days)>();
        foreach (var i in items)
        {
            if (!rows.TryGetValue(i.Key, out var row))
                db.ReviewReminders.Add(row = new ReviewReminder { Scope = scope, Key = i.Key, Since = i.Since ?? now });
            else if (i.Since != null && row.Since != i.Since)
            {
                row.Since = i.Since.Value;
                row.LastAt = null;
                row.Count = 0;
            }
            if (now - (row.LastAt ?? row.Since) < Every) continue;
            row.LastAt = now;
            row.Count++;
            due.Add((i, (int)(now - row.Since).TotalDays));
        }
        await db.SaveChangesAsync();
        foreach (var (item, days) in due) await item.Send(days);
        return due.Count;
    }
}

public partial class OrderService
{
    /// <summary>
    /// 工单里等人处理的事：各种申请待审批、收费待报价 / 审核 / 确认、完工待验收。
    /// 测试工单和正式工单分两遍跑，测试的只提醒测试账号、也不发钉钉群。
    /// </summary>
    public async Task<int> RemindPending()
    {
        var before = _db.DemoView;
        try
        {
            var n = 0;
            foreach (var demo in new[] { false, true })
            {
                _db.DemoView = demo;
                n += await ReviewReminders.Run(_db, demo ? "order-demo" : "order", await PendingReviews(demo), _clock.Now);
            }
            return n;
        }
        finally { _db.DemoView = before; }
    }

    private async Task<List<ReviewReminders.Item>> PendingReviews(bool demo)
    {
        var list = new List<ReviewReminders.Item>();
        async Task<List<Employee>> Supervisors(WorkOrder o) =>
            await _db.Employees.AsNoTracking().SupervisorsOf(o.BranchId).Where(e => e.Enabled).OrderBy(e => e.Id).ToListAsync();
        async Task Send(WorkOrder o, string title, string what, List<Employee> to, int days)
        {
            if (to.Count == 0) return;
            var text = $"已等 {days} 天：{what}";
            if (!demo) await _notifier.NotifyAsync(title, $"**{o.CustomerName}**（{o.OrderNo}）{text}，请尽快处理。", to.Select(e => e.Phone).ToList());
            await Push(o, new Employee { Id = 0, Name = "系统提醒" }, _clock.Now, title, Cut(text, 60), to.ToArray());
        }

        foreach (var r in await _db.OrderRequests.AsNoTracking().Include(r => r.Order).Include(r => r.Requester)
                     .Where(r => r.Status == RequestStatus.Pending).OrderBy(r => r.Id).ToListAsync())
        {
            var o = r.Order!;
            var what = r.Requester?.Name + r.Type switch
            {
                OrderRequestType.Hold => "申请暂停",
                OrderRequestType.AddAssistant => "申请加协助人",
                OrderRequestType.Escalate => "申请升级服务方式",
                OrderRequestType.EditDevice => "申请修改设备资料",
                OrderRequestType.SupplementPunch => "申请补卡",
                _ => "申请删除工单"
            };
            list.Add(new($"req:{r.Id}", r.CreatedAt, async days =>
                await Send(o, "有申请待审批", what,
                    r.Type == OrderRequestType.DeleteOrder && await OrderDeleteRules.SalesLine(_db, r.Requester?.Role, o.BranchId)
                        ? await SalesDirectors(o) : await Supervisors(o), days)));
        }

        foreach (var c in await _db.OrderCharges.AsNoTracking().Include(c => c.Order).Include(c => c.Sales)
                     .Where(c => Doing.Contains(c.Order!.Status) && (c.Status == ChargeStatus.Quoting
                         || c.Status == ChargeStatus.DirectorReview || c.Status == ChargeStatus.SupervisorConfirm)).OrderBy(c => c.Id).ToListAsync())
        {
            var o = c.Order!;
            var since = c.Status switch
            {
                ChargeStatus.Quoting => c.CreatedAt,
                ChargeStatus.DirectorReview => c.QuotedAt ?? c.CreatedAt,
                _ => c.ReviewedAt ?? c.QuotedAt ?? c.CreatedAt
            };
            // 被退回的没有单独记时间，从第一次看到它停在这里算起
            var returned = c.ReturnNote != null;
            list.Add(new($"charge:{c.Id}:{c.Status}{(returned ? ":returned" : "")}", returned ? null : since, async days =>
            {
                var (title, what, to) = c.Status switch
                {
                    ChargeStatus.Quoting => ("有收费待你报价", "收费等你报价", c.Sales is { Enabled: true } ? new List<Employee> { c.Sales } : new()),
                    ChargeStatus.DirectorReview => ("有收费待你审核", "收费报价等你审核", await SalesDirectors(o)),
                    _ => ("有收费待你确认", "收费等你确认", await Supervisors(o))
                };
                await Send(o, title, what, to, days);
            }));
        }

        foreach (var o in await _db.Orders.AsNoTracking().Include(o => o.Assignee)
                     .Where(o => o.Status == OrderStatus.Submitted && o.SubmittedAt != null).OrderBy(o => o.Id).ToListAsync())
            list.Add(new($"submitted:{o.Id}", o.SubmittedAt, async days =>
                await Send(o, "工单待验收", $"{o.Assignee?.Name}已提交完工，等你验收", await Supervisors(o), days)));
        return list;
    }
}

/// <summary>每半小时看一遍；只在白天（9 点到 20 点）发，免得半夜打扰</summary>
public class ReviewReminderWorker : BackgroundService
{
    private readonly IServiceScopeFactory _scopes;
    private readonly ILogger<ReviewReminderWorker> _logger;

    public ReviewReminderWorker(IServiceScopeFactory scopes, ILogger<ReviewReminderWorker> logger)
    {
        _scopes = scopes;
        _logger = logger;
    }

    public static bool Daytime(DateTime now) => now.Hour is >= 9 and < 20;

    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        try
        {
            await Task.Delay(TimeSpan.FromMinutes(1), stop);
            using var timer = new PeriodicTimer(TimeSpan.FromMinutes(30));
            do
            {
                try { await Once(); }
                catch (Exception ex) { _logger.LogWarning(ex, "定时提醒这一轮没跑成（半小时后再来）"); }
            } while (await timer.WaitForNextTickAsync(stop));
        }
        catch (OperationCanceledException) { /* 停服务 */ }
    }

    private async Task Once()
    {
        using var scope = _scopes.CreateScope();
        var sp = scope.ServiceProvider;
        if (!Daytime(sp.GetRequiredService<IClock>().Now)) return;
        var n = await sp.GetRequiredService<OrderService>().RemindPending() + await sp.GetRequiredService<AccountService>().RemindPending();
        if (n > 0) _logger.LogInformation("定时提醒：{Count} 件事满 3 天没处理，已再次提醒", n);
    }
}
