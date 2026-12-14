using Huotong.AfterSales.Api.Data;
using Huotong.AfterSales.Api.Domain;
using Huotong.AfterSales.Api.Dtos;
using Huotong.AfterSales.Api.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace Huotong.AfterSales.Api.Services;

/// <summary>
/// v2.20 总经理助理在小程序里管人：看人员名单；给普通账号改岗位、部门、注册审批权限，停用 / 启用。
/// 管理员、总经理、总经理助理这三类账号，以及带管理员权限的账号，她只能看不能改（要改去电脑后台）。
/// </summary>
public class AssistantService
{
    private readonly AppDbContext _db;
    private readonly AdminService _admin;
    private readonly FileService _files;

    public AssistantService(AppDbContext db, AdminService admin, FileService files)
    {
        _db = db;
        _admin = admin;
        _files = files;
    }

    /// <summary>138 0013 8000 → 138****8000（名单里不露完整手机号）</summary>
    public static string Mask(string phone) =>
        phone.Length == 11 ? phone[..3] + "****" + phone[7..] : phone;

    public static bool Editable(Employee e, int myId) =>
        e.Id != myId && !e.IsAdmin && Positions.Basic.Contains(e.DisplayPosition);

    private StaffDto ToDto(Employee e, int myId) => new()
    {
        Id = e.Id, Name = e.Name, Phone = Mask(e.Phone), Position = e.DisplayPosition, PositionName = Positions.Name(e.DisplayPosition),
        Department = e.Department, Enabled = e.Enabled, CanApprove = e.IsAdmin || e.CanApprove, IsAdmin = e.IsAdmin,
        AvatarUrl = e.AvatarFile == null ? null : _files.Url(e.AvatarFile), CreatedAt = e.CreatedAt, Editable = Editable(e, myId),
        BranchId = e.BranchId, BranchName = _admin.ToDto(e).BranchName
    };

    public async Task<StaffListDto> List(CurrentUser me)
    {
        var all = await _db.Employees.Include(e => e.AvatarFile).OrderBy(e => e.Id).ToListAsync();
        return new StaffListDto
        {
            Items = all.Select(e => ToDto(e, me.Id)).ToList(),
            Branches = await _db.Branches.AsNoTracking().Where(b => b.Enabled).OrderBy(b => b.Id).Select(b => new BranchOption { Id = b.Id, Name = b.Name }).ToListAsync(),
            Departments = Departments.All.ToList(),
            Positions = Positions.Basic.Select(p => new StaffPositionDto { Key = p, Name = Positions.Name(p) }).ToList()
        };
    }

    public async Task<StaffDto> Update(int id, StaffUpdateRequest req, CurrentUser me)
    {
        var e = await _db.Employees.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id) ?? throw BizException.NotFound("员工不存在");
        if (e.Id == me.Id) throw BizException.Forbidden("不能改自己的账号");
        if (!Editable(e, me.Id)) throw BizException.Forbidden("这个账号要到电脑后台才能改");
        var position = req.Position ?? e.DisplayPosition;
        if (!Positions.Basic.Contains(position)) throw BizException.BadRequest("这个岗位要到电脑后台设置");
        await _admin.UpdateEmployee(id, new EmployeeUpdateRequest
        {
            Name = e.Name, Phone = e.Phone, Position = position, Department = req.Department ?? e.Department, BranchId = req.BranchId,
            IsAdmin = false, CanApprove = req.CanApprove ?? e.CanApprove, Enabled = req.Enabled ?? e.Enabled
        }, me);
        var saved = await _db.Employees.AsNoTracking().Include(x => x.AvatarFile).FirstAsync(x => x.Id == id);
        return ToDto(saved, me.Id);
    }
}
