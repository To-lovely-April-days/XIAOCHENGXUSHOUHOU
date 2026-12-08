using Huotong.AfterSales.Api.Dtos;
using Huotong.AfterSales.Api.Infrastructure;
using Huotong.AfterSales.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Huotong.AfterSales.Api.Controllers;

/// <summary>
/// v2.20 总经理助理：人员名单和权限、所有人的工时（只看）、导出 Excel（和电脑后台是同一份）。
/// 注册审批用的还是 /api/registrations（她自带注册审批权限）。
/// </summary>
[Route("api/assistant")]
[Authorize(Roles = "Assistant")]
public class AssistantController : ApiControllerBase
{
    private const string Xlsx = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    private readonly AssistantService _assistant;
    private readonly AdminService _admin;
    private readonly AdminReportService _reports;
    private readonly HoursService _hours;
    private readonly IClock _clock;

    public AssistantController(AssistantService assistant, AdminService admin, AdminReportService reports, HoursService hours, IClock clock)
    {
        _assistant = assistant;
        _admin = admin;
        _reports = reports;
        _hours = hours;
        _clock = clock;
    }

    [HttpGet("staff")]
    public async Task<ApiResponse<StaffListDto>> Staff() => Ok(await _assistant.List(Me));

    [HttpPut("staff/{id:int}")]
    public async Task<ApiResponse<StaffDto>> UpdateStaff(int id, [FromBody] StaffUpdateRequest req) => Ok(await _assistant.Update(id, req, Me));

    /// <summary>v2.23 销售转接：这位销售名下有多少、能交给谁</summary>
    [HttpGet("staff/{id:int}/handover")]
    public async Task<ApiResponse<SalesHandoverInfoDto>> HandoverInfo([FromServices] HandoverService handover, int id) => Ok(await handover.Info(id));

    [HttpPost("staff/{id:int}/handover")]
    public async Task<ApiResponse<SalesHandoverResultDto>> Handover([FromServices] HandoverService handover, int id,
        [FromBody] SalesHandoverRequest req) => Ok(await handover.Handover(id, req, Me));

    /// <summary>工时：每个工程师一行（和电脑后台「工时」页同一份）</summary>
    [HttpGet("hours")]
    public async Task<ApiResponse<AdminHoursDto>> Hours([FromQuery] int? year, [FromQuery] int? month)
    {
        var now = _clock.Now;
        return Ok(await _reports.Hours(year ?? now.Year, month ?? now.Month));
    }

    /// <summary>一个人这个月每天的明细</summary>
    [HttpGet("hours/month")]
    public async Task<ApiResponse<MonthHoursDto>> HoursMonth([FromQuery] int engineerId, [FromQuery] int? year, [FromQuery] int? month)
    {
        var now = _clock.Now;
        return Ok(await _hours.Month(engineerId, year ?? now.Year, month ?? now.Month));
    }

    /// <summary>工时表。engineerIds 逗号分隔，不传 = 全部</summary>
    [HttpGet("export/hours")]
    [Produces(Xlsx, "application/json")]
    public async Task<IActionResult> ExportHours([FromQuery] int? year, [FromQuery] int? month, [FromQuery] string? engineerIds)
    {
        var now = _clock.Now;
        int y = year ?? now.Year, m = month ?? now.Month;
        var ids = (engineerIds ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(x => int.TryParse(x, out var n) ? n : 0).Where(n => n > 0).ToList();
        var bytes = await _admin.ExportHours(y, m, ids);
        return File(bytes, Xlsx, $"工时表_{y}年{m}月.xlsx");
    }

    /// <summary>工单台账：按建单日期（from / to 为 yyyy-MM-dd）</summary>
    [HttpGet("export/orders")]
    [Produces(Xlsx, "application/json")]
    public async Task<IActionResult> ExportOrders([FromQuery] string? from, [FromQuery] string? to)
    {
        var bytes = await _admin.ExportOrders(from, to, null);
        return File(bytes, Xlsx, $"工单台账_{_clock.Now:yyyyMMddHHmm}.xlsx");
    }
}
