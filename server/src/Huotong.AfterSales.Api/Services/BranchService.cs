using Huotong.AfterSales.Api.Data;
using Huotong.AfterSales.Api.Domain;
using Huotong.AfterSales.Api.Dtos;
using Huotong.AfterSales.Api.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace Huotong.AfterSales.Api.Services;

/// <summary>
/// v2.27 分公司管理：建分公司、改名、停用。只有总部的管理员（含从电脑后台登录的总经理助理）能用。
/// 调人不在这里：在账号管理里改每个人的「所属分公司」。
/// </summary>
public class BranchService
{
    private readonly AppDbContext _db;
    private readonly IClock _clock;
    private readonly OrderViewBuilder? _view;

    public BranchService(AppDbContext db, IClock clock, OrderViewBuilder? view = null)
    {
        _db = db;
        _clock = clock;
        _view = view;
    }

    public static void NeedHeadquarters(CurrentUser user)
    {
        if (!user.Admin || user.BranchId != null) throw BizException.Forbidden("只有总部的管理员可以管理分公司");
    }

    /// <summary>下拉框用：启用的分公司。有分公司的人只拿到自己那一个</summary>
    /// <param name="anonymous">没登录（注册页）：只给正式的分公司，测试分公司不露出来</param>
    public async Task<List<BranchOption>> Options(CurrentUser? user = null, bool anonymous = false)
    {
        var q = _db.Branches.AsNoTracking().Where(b => b.Enabled);
        if (anonymous) q = q.Where(b => !b.IsDemo);
        if (user?.BranchId != null) q = q.Where(b => b.Id == user.BranchId);
        return await q.OrderBy(b => b.Id).Select(b => new BranchOption { Id = b.Id, Name = b.Name }).ToListAsync();
    }

    private static readonly Position[] Order = { Position.Supervisor, Position.SalesManager, Position.Sales, Position.Engineer };

    public async Task<BranchListDto> List(CurrentUser user)
    {
        NeedHeadquarters(user);
        var branches = await _db.Branches.AsNoTracking().OrderBy(b => b.Id).ToListAsync();
        var people = await _db.Employees.AsNoTracking().Where(e => e.Enabled).ToListAsync();
        var orders = await _db.Orders.AsNoTracking().Where(o => o.Status != OrderStatus.Voided)
            .Select(o => new { o.BranchId, o.Status }).ToListAsync();
        var customers = (await _db.Customers.AsNoTracking().Select(c => c.BranchId).ToListAsync())
            .GroupBy(x => x ?? 0).ToDictionary(g => g.Key, g => g.Count());
        var dto = new BranchListDto
        {
            // 带管理员权限的人可以留在总部；普通岗位又没有管理员权限、还没归分公司的才算「没分」
            HeadquartersPeople = people.Count(e => e.BranchId == null && (e.IsAdmin || !BranchRules.NeedsBranch(e.DisplayPosition))),
            Unassigned = branches.Count == 0 ? 0 : people.Count(e => e.BranchId == null && !e.IsAdmin && BranchRules.NeedsBranch(e.DisplayPosition))
        };
        foreach (var b in branches)
        {
            var mine = people.Where(e => e.BranchId == b.Id).ToList();
            var byPos = mine.GroupBy(e => e.DisplayPosition).ToDictionary(g => g.Key, g => g.Count());
            dto.Items.Add(new BranchDto
            {
                Id = b.Id, Name = b.Name, Enabled = b.Enabled, CreatedAt = b.CreatedAt, People = mine.Count,
                PeopleText = string.Join(" · ", Order.Where(byPos.ContainsKey).Select(p => $"{Positions.Name(p)} {byPos[p]}")),
                HasSupervisor = byPos.ContainsKey(Position.Supervisor), HasSalesManager = byPos.ContainsKey(Position.SalesManager),
                OpenOrders = orders.Count(o => o.BranchId == b.Id && o.Status != OrderStatus.Closed),
                TotalOrders = orders.Count(o => o.BranchId == b.Id),
                Customers = customers.GetValueOrDefault(b.Id)
            });
        }
        return dto;
    }

    private async Task<string> CleanName(string? raw, int? selfId)
    {
        var name = (raw ?? "").Trim();
        if (name.Length == 0) throw BizException.BadRequest("请填写分公司名称");
        if (name.Length > 20) throw BizException.BadRequest("分公司名称不能超过 20 个字");
        if (name == BranchRules.HqName) throw BizException.BadRequest("「总部」是保留的名字，请换一个");
        if (await _db.Branches.IgnoreQueryFilters().AnyAsync(b => b.Name == name && b.Id != selfId)) throw BizException.Conflict("已经有同名的分公司了");
        return name;
    }

    public async Task<BranchDto> Create(BranchSaveRequest r, CurrentUser user)
    {
        NeedHeadquarters(user);
        var b = new Branch { Name = await CleanName(r.Name, null), Enabled = true, CreatedAt = _clock.Now };
        _db.Branches.Add(b);
        await _db.SaveChangesAsync();
        _view?.ForgetBranchNames();
        return (await List(user)).Items.First(x => x.Id == b.Id);
    }

    public async Task<BranchDto> Update(int id, BranchSaveRequest r, CurrentUser user)
    {
        NeedHeadquarters(user);
        var b = await _db.Branches.FirstOrDefaultAsync(x => x.Id == id) ?? throw BizException.NotFound("分公司不存在");
        if (r.Name != null) b.Name = await CleanName(r.Name, id);
        if (r.Enabled == false && b.Enabled)
        {
            // 停用 = 不能再往里加人、建单。里面还有在职的人时不让停，免得他们建不了单
            var n = await _db.Employees.CountAsync(e => e.BranchId == id && e.Enabled);
            if (n > 0) throw BizException.Conflict($"这个分公司还有 {n} 个在职的人，先把他们调到别的分公司再停用");
            b.Enabled = false;
        }
        else if (r.Enabled == true) b.Enabled = true;
        await _db.SaveChangesAsync();
        _view?.ForgetBranchNames();
        return (await List(user)).Items.First(x => x.Id == b.Id);
    }

    /// <summary>删除：只有完全没用过的（没有人、没有工单、没有客户、没有注册申请）才能删</summary>
    public async Task Delete(int id, CurrentUser user)
    {
        NeedHeadquarters(user);
        var b = await _db.Branches.FirstOrDefaultAsync(x => x.Id == id) ?? throw BizException.NotFound("分公司不存在");
        var used = await _db.Employees.IgnoreQueryFilters().AnyAsync(e => e.BranchId == id)
                   || await _db.Orders.IgnoreQueryFilters().AnyAsync(o => o.BranchId == id)
                   || await _db.Customers.IgnoreQueryFilters().AnyAsync(c => c.BranchId == id)
                   || await _db.Registrations.IgnoreQueryFilters().AnyAsync(x => x.BranchId == id && x.Status == RegistrationStatus.Pending);
        if (used) throw BizException.Conflict("这个分公司已经有人或工单了，不能删除，可以改成停用");
        _db.Branches.Remove(b);
        await _db.SaveChangesAsync();
    }
}
