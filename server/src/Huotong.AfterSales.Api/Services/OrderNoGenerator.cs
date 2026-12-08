using System.Globalization;

namespace Huotong.AfterSales.Api.Services;

public static class OrderNoGenerator
{
    /// <summary>demo = 测试账号建的单：用 CST- 开头，不占正式的 SH- 流水号</summary>
    public static string Prefix(DateTime date, bool demo = false) => $"{(demo ? "CST" : "SH")}-{date:yyyyMMdd}-";

    /// <summary>根据当日已有最大单号生成下一个（001 起）</summary>
    public static string Next(DateTime date, string? currentMax, bool demo = false)
    {
        var seq = 0;
        var prefix = Prefix(date, demo);
        if (!string.IsNullOrEmpty(currentMax) && currentMax.StartsWith(prefix) &&
            int.TryParse(currentMax[prefix.Length..], NumberStyles.None, CultureInfo.InvariantCulture, out var n))
            seq = n;
        return prefix + (seq + 1).ToString("000", CultureInfo.InvariantCulture);
    }
}
