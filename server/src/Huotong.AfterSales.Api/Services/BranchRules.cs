using Huotong.AfterSales.Api.Data;
using Huotong.AfterSales.Api.Domain;
using Huotong.AfterSales.Api.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace Huotong.AfterSales.Api.Services;

/// <summary>
/// v2.27 分公司规则里「找人」的那一半（「看单」的那一半在 AppDbContext 的统一过滤里）。
/// 员工表本身不按分公司过滤，所以凡是列名单、选收件人的地方都要经过这里。
/// </summary>
public static class BranchRules
{
    public const string HqName = "总部";

    /// <summary>当前登录人能管到的人：有分公司的只看本分公司的；总部的看全部</summary>
    public static IQueryable<Employee> VisibleTo(this IQueryable<Employee> q, CurrentUser user) =>
        user.BranchId == null ? q : q.Where(e => e.BranchId == user.BranchId);

    /// <summary>同上，但不用传登录人：直接按这次请求的分公司范围（AppDbContext.BranchScope）</summary>
    public static IQueryable<Employee> InScope(this IQueryable<Employee> q, AppDbContext db)
    {
        var scope = db.BranchScope;
        return scope == null ? q : q.Where(e => e.BranchId == scope);
    }

    /// <summary>有分公司的管理员 / 主管只能动本分公司的账号</summary>
    public static void EnsureManageable(AppDbContext db, Employee e)
    {
        if (db.BranchScope != null && e.BranchId != db.BranchScope) throw BizException.Forbidden("只能管理本分公司的账号");
    }

    /// <summary>
    /// 一个人该归哪个分公司。总部岗位（管理员 / 总经理 / 助理）固定在总部，而且只有总部的人能设；
    /// 普通岗位：指定了就用指定的；没指定时保持原来的；原来也没有的按 Resolve 的规则定。
    /// 带管理员权限的人可以留在总部（requested = 0 表示「放到总部」）；编辑一个本来就在总部的管理员、又没指定时不动他。
    /// </summary>
    public const int Hq = 0;

    public static async Task<int?> ForEmployee(AppDbContext db, Position position, bool isAdmin, int? requested, int? current, bool existing)
    {
        if (!NeedsBranch(position))
        {
            if (db.BranchScope != null) throw BizException.Forbidden("管理员、总经理、总经理助理属于总部，只能由总部的管理员设置");
            return null;
        }
        if (requested == Hq)
        {
            if (!await db.Branches.AnyAsync()) return null;
            if (!isAdmin) throw BizException.BadRequest("只有带管理员权限的账号可以放在总部，其他人请选一个分公司");
            if (db.BranchScope != null) throw BizException.Forbidden("只有总部的管理员可以把账号放到总部");
            return null;
        }
        if (requested == null && current != null) return current;
        if (requested == null && existing && isAdmin) return null;
        return await Resolve(db, requested, db.BranchScope, "这个人");
    }

    /// <summary>这张工单所属分公司的人（不含总部）。销售、销售主管用这个：报价、审核收费只找本分公司的</summary>
    public static IQueryable<Employee> OfBranch(this IQueryable<Employee> q, int? branchId) =>
        q.Where(e => e.BranchId == branchId);

    /// <summary>这张工单要提醒的主管：所属分公司的售后主管 + 总部有主管身份的人（管理员）</summary>
    public static IQueryable<Employee> SupervisorsOf(this IQueryable<Employee> q, int? branchId) =>
        q.Where(e => e.Role == Role.Supervisor && (e.BranchId == null || e.BranchId == branchId));

    /// <summary>哪些岗位必须归到某个分公司（其余的 = 总经理 / 助理 / 管理员，固定在总部）</summary>
    public static bool NeedsBranch(Position p) => Positions.Basic.Contains(p);

    public static async Task<Dictionary<int, string>> Names(AppDbContext db) =>
        await db.Branches.AsNoTracking().ToDictionaryAsync(b => b.Id, b => b.Name);

    public static string NameOf(IReadOnlyDictionary<int, string> names, int? branchId) =>
        branchId == null ? HqName : names.GetValueOrDefault(branchId.Value, "");

    /// <summary>
    /// 给一个人定分公司：指定了就用指定的（要存在且启用）；没指定时，操作人有分公司就归到操作人的分公司，
    /// 否则只有一个分公司就归它；有多个分公司又没指定 → 报错让他选。还没有任何分公司时返回 null（不分）。
    /// </summary>
    public static async Task<int?> Resolve(AppDbContext db, int? requested, int? actorBranchId, string what)
    {
        if (requested != null)
        {
            var b = await db.Branches.AsNoTracking().FirstOrDefaultAsync(x => x.Id == requested)
                    ?? throw BizException.BadRequest("所选分公司不存在");
            if (!b.Enabled) throw BizException.BadRequest($"「{b.Name}」已停用，请选别的分公司");
            if (actorBranchId != null && actorBranchId != b.Id) throw BizException.Forbidden("只能选自己所在的分公司");
            return b.Id;
        }
        if (actorBranchId != null) return actorBranchId;
        var enabled = await db.Branches.AsNoTracking().Where(x => x.Enabled).Select(x => x.Id).Take(2).ToListAsync();
        if (enabled.Count == 1) return enabled[0];
        if (enabled.Count == 0) return null;
        throw BizException.BadRequest($"请选择{what}所属的分公司");
    }
}
