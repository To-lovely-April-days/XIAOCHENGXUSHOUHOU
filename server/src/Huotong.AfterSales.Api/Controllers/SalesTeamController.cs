using Huotong.AfterSales.Api.Domain;
using Huotong.AfterSales.Api.Dtos;
using Huotong.AfterSales.Api.Infrastructure;
using Huotong.AfterSales.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Huotong.AfterSales.Api.Controllers;

/// <summary>
/// v2.24 销售主管的「人员管理」：看销售团队每个人名下有多少工单和客户，离职 / 换岗时转给另一位销售。
/// 只能转单；停用账号、改岗位还是总经理助理和管理员的事。
/// </summary>
[Route("api/sales-team")]
[Authorize(Roles = "Sales")]
public class SalesTeamController : ApiControllerBase
{
    private readonly HandoverService _handover;

    public SalesTeamController(HandoverService handover) => _handover = handover;

    private void EnsureManager()
    {
        if (!Me.SalesManager) throw BizException.Forbidden("只有销售主管可以管理销售团队");
    }

    [HttpGet]
    public async Task<ApiResponse<List<SalesOwnDto>>> Team()
    {
        EnsureManager();
        return Ok(await _handover.Team());
    }

    [HttpGet("{id:int}/handover")]
    public async Task<ApiResponse<SalesHandoverInfoDto>> Info(int id)
    {
        EnsureManager();
        await _handover.EnsureInTeam(id);
        return Ok(await _handover.Info(id));
    }

    [HttpPost("{id:int}/handover")]
    public async Task<ApiResponse<SalesHandoverResultDto>> Handover(int id, [FromBody] SalesHandoverRequest req)
    {
        EnsureManager();
        if (req.Disable) throw BizException.Forbidden("停用账号要找总经理助理或管理员");
        await _handover.EnsureInTeam(id);
        return Ok(await _handover.Handover(id, req, Me));
    }
}
