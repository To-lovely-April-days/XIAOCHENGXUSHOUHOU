using Huotong.AfterSales.Api.Dtos;
using Huotong.AfterSales.Api.Infrastructure;
using Huotong.AfterSales.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Huotong.AfterSales.Api.Controllers;

/// <summary>v2.14 主管统计（小程序「统计」页）</summary>
[Route("api/stats")]
[Authorize(Roles = "Supervisor,Boss")]
public class StatsController : ApiControllerBase
{
    private readonly StatsService _stats;

    public StatsController(StatsService stats) => _stats = stats;

    [HttpGet("month")]
    public async Task<ApiResponse<StatsMonthDto>> Month([FromQuery] int? year, [FromQuery] int? month) => Ok(await _stats.Month(year, month));
}
