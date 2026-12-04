using Huotong.AfterSales.Api.Domain;

namespace Huotong.AfterSales.Api.Infrastructure;

/// <summary>
/// v2.20 总经理助理只管人和工时，不碰工单：除了下面这几类接口，其余一律拒绝。
/// 用白名单在 HTTP 层统一拦，这样以后新加的工单类接口默认她就进不去。
/// </summary>
public static class AssistantGuard
{
    public const string Message = "总经理助理账号不能查看或操作工单";

    private static readonly string[] Allowed =
    {
        "/api/me", "/api/auth", "/api/registrations", "/api/assistant"
    };

    public static bool Blocks(string? role, string? path)
    {
        if (role != nameof(Role.Assistant)) return false;
        var p = (path ?? "").TrimEnd('/');
        if (!p.StartsWith("/api/", StringComparison.OrdinalIgnoreCase)) return false; // 头像等静态文件
        // 上传头像要先 POST /api/files；别的文件接口（工单附件）不放开
        if (p.Equals("/api/files", StringComparison.OrdinalIgnoreCase)) return false;
        return !Allowed.Any(a => p.Equals(a, StringComparison.OrdinalIgnoreCase) || p.StartsWith(a + "/", StringComparison.OrdinalIgnoreCase));
    }
}
