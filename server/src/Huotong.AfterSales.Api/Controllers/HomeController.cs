using Huotong.AfterSales.Api.Dtos;
using Huotong.AfterSales.Api.Infrastructure;
using Huotong.AfterSales.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Huotong.AfterSales.Api.Controllers;

[Authorize]
public class HomeController : ApiControllerBase
{
    private readonly HomeService _home;

    public HomeController(HomeService home) => _home = home;

    [HttpGet("api/home/engineer")]
    [Authorize(Roles = "Engineer")]
    public async Task<ApiResponse<EngineerHomeDto>> Engineer() => Ok(await _home.Engineer(Me));

    [HttpGet("api/home/supervisor")]
    [Authorize(Roles = "Supervisor")]
    public async Task<ApiResponse<SupervisorHomeDto>> Supervisor() => Ok(await _home.Supervisor(Me));

    /// <summary>v2.18 总经理总览</summary>
    [HttpGet("api/home/boss")]
    [Authorize(Roles = "Boss")]
    public async Task<ApiResponse<BossHomeDto>> Boss() => Ok(await _home.Boss(Me));

    /// <summary>v2.2 在职销售名单（工程师发起收费确认时选人）</summary>
    [HttpGet("api/sales")]
    public async Task<ApiResponse<List<UserBrief>>> Sales([FromQuery] int? orderId = null) => Ok(await _home.Sales(Me, orderId));

    /// <summary>工程师负载；v1.1 起对工程师开放（负责人申请协助人时要选人）</summary>
    [HttpGet("api/engineers")]
    [Authorize(Roles = "Supervisor,Engineer")]
    public async Task<ApiResponse<List<EngineerLoadDto>>> Engineers([FromQuery] bool allBranches = false) => Ok(await _home.Engineers(Me, allBranches));
}
