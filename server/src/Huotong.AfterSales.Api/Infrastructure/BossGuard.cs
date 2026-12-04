using Huotong.AfterSales.Api.Domain;

namespace Huotong.AfterSales.Api.Infrastructure;

/// <summary>
/// v2.18 总经理账号只看不操作：除了自己的资料（密码、头像、提醒设置、通知已读、退出）和登录，其余写操作一律拒绝。
/// 在 HTTP 层统一拦，这样以后新加的接口不用每个都记得判断。
/// </summary>
public static class BossGuard
{
    public const string Message = "总经理账号只能查看，不能操作";

    public static bool Blocks(string? role, string method, string? path)
    {
        if (role != nameof(Role.Boss)) return false;
        if (HttpMethods.IsGet(method) || HttpMethods.IsHead(method) || HttpMethods.IsOptions(method)) return false;
        var p = (path ?? "").TrimEnd('/');
        var own = p.Equals("/api/me", StringComparison.OrdinalIgnoreCase)
                  || p.StartsWith("/api/me/", StringComparison.OrdinalIgnoreCase)
                  || p.StartsWith("/api/auth/", StringComparison.OrdinalIgnoreCase)
                  || p.Equals("/api/files", StringComparison.OrdinalIgnoreCase);
        return !own;
    }
}
