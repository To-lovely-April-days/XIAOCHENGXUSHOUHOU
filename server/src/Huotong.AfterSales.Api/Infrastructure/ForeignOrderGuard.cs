using Huotong.AfterSales.Api.Data;
using Microsoft.AspNetCore.Mvc.Filters;

namespace Huotong.AfterSales.Api.Infrastructure;

/// <summary>
/// v2.27 挂在工单接口上：凡是「改」某一张工单的请求（POST / PUT / DELETE，路径里带工单 id），
/// 先确认这张单不是「别的分公司的、当前登录人只能看」的那种。
/// </summary>
[AttributeUsage(AttributeTargets.Class)]
public sealed class ForeignOrderGuardAttribute : Attribute, IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var http = context.HttpContext;
        if (!HttpMethods.IsGet(http.Request.Method) && context.RouteData.Values.TryGetValue("id", out var raw)
            && int.TryParse(raw?.ToString(), out var id))
        {
            await http.RequestServices.GetRequiredService<AppDbContext>().EnsureCanModifyOrder(id);
        }
        await next();
    }
}
