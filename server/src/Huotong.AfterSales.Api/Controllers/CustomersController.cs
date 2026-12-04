using Huotong.AfterSales.Api.Dtos;
using Huotong.AfterSales.Api.Infrastructure;
using Huotong.AfterSales.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Huotong.AfterSales.Api.Controllers;

/// <summary>v2.14 销售的客户：每个销售只看、只改自己的</summary>
[Route("api/customers")]
[Authorize(Roles = "Sales,Boss")]
public class CustomersController : ApiControllerBase
{
    private readonly CustomerService _customers;

    public CustomersController(CustomerService customers) => _customers = customers;

    [HttpGet]
    public async Task<ApiResponse<List<CustomerListItem>>> List([FromQuery] string? keyword, [FromQuery] int? ownerId = null) =>
        Ok(await _customers.List(Me, keyword, ownerId));

    [HttpGet("{id:int}")]
    public async Task<ApiResponse<CustomerDetailDto>> Detail(int id) => Ok(await _customers.Detail(id, Me));

    [HttpPost]
    public async Task<ApiResponse<CustomerDetailDto>> Create([FromBody] SaveCustomerRequest req) => Ok(await _customers.Create(req, Me));

    [HttpPut("{id:int}")]
    public async Task<ApiResponse<CustomerDetailDto>> Update(int id, [FromBody] SaveCustomerRequest req) => Ok(await _customers.Update(id, req, Me));
}
