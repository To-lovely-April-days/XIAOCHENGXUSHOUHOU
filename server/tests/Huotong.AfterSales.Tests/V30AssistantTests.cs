using ClosedXML.Excel;
using Huotong.AfterSales.Api.Domain;
using Huotong.AfterSales.Api.Dtos;
using Huotong.AfterSales.Api.Infrastructure;
using Huotong.AfterSales.Api.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace Huotong.AfterSales.Tests;

/// <summary>v2.20 总经理助理：审批注册、管人、看工时、导出；不碰工单。导出的 Excel 前面多了算好的统计表</summary>
public sealed class V30AssistantTests : V11TestBase
{
    private sealed class FakeWx : IWeChatService
    {
        public Task<string> Code2Session(string code) => Task.FromResult("openid-" + code);
        public Task<string> GetPhoneNumber(string phoneCode) => Task.FromResult(phoneCode);
    }

    private readonly AssistantService Assistant;

    public V30AssistantTests()
    {
        Assistant = new AssistantService(Db, Admin, Files);
    }

    private async Task<CurrentUser> NewAssistant()
    {
        var dto = await Admin.CreateEmployee(new EmployeeCreateRequest
        {
            Name = "李助理", Phone = "13900008888", Position = Position.Assistant, Department = "总经办", IsAdmin = true, CanApprove = false
        });
        return new CurrentUser(dto.Id, Role.Assistant);
    }

    [Fact]
    public async Task AssistantCanApproveButIsNotAnAdmin()
    {
        var a = await NewAssistant();
        var e = await Db.Employees.AsNoTracking().SingleAsync(x => x.Id == a.Id);
        Assert.Equal((Role.Assistant, Position.Assistant, false, true), (e.Role, e.Position, e.IsAdmin, e.CanApprove));
        Assert.Equal("总经理助理", Positions.Name(e.DisplayPosition));
        Assert.Equal(Role.Assistant, Positions.ToRole(Position.Assistant));
        Assert.Equal(Position.Assistant, Positions.FromRole(Role.Assistant));

        // 在电脑后台改她：审批权限关不掉，管理员权限给不上
        await Admin.UpdateEmployee(a.Id, new EmployeeUpdateRequest
        {
            Name = "李助理", Phone = "13900008888", Position = Position.Assistant, Department = "总经办", IsAdmin = true, CanApprove = false, Enabled = true
        }, Sup);
        e = await Db.Employees.AsNoTracking().SingleAsync(x => x.Id == a.Id);
        Assert.Equal((false, true), (e.IsAdmin, e.CanApprove));
    }

    [Theory]
    [InlineData("Assistant", "/api/me", false)]
    [InlineData("Assistant", "/api/me/inbox/unread", false)]
    [InlineData("Assistant", "/api/auth/login", false)]
    [InlineData("Assistant", "/api/registrations", false)]
    [InlineData("Assistant", "/api/registrations/3/approve", false)]
    [InlineData("Assistant", "/api/assistant/staff", false)]
    [InlineData("Assistant", "/api/assistant/export/hours", false)]
    [InlineData("Assistant", "/api/files", false)]
    [InlineData("Assistant", "/uploads/avatar/1.jpg", false)]
    // 工单这一边一律进不去，连看都不行
    [InlineData("Assistant", "/api/orders", true)]
    [InlineData("Assistant", "/api/orders/3", true)]
    [InlineData("Assistant", "/api/home/supervisor", true)]
    [InlineData("Assistant", "/api/customers", true)]
    [InlineData("Assistant", "/api/stats/month", true)]
    [InlineData("Assistant", "/api/admin/employees", true)]
    [InlineData("Assistant", "/api/files/3", true)]
    [InlineData("Assistant", "/api/assistantx", true)]
    // 别的角色不受影响
    [InlineData("Supervisor", "/api/orders", false)]
    [InlineData("Boss", "/api/orders", false)]
    [InlineData(null, "/api/orders", false)]
    public void HttpGuardOnlyLetsTheAssistantReachPeopleAndHours(string? role, string path, bool blocked) =>
        Assert.Equal(blocked, AssistantGuard.Blocks(role, path));

    [Fact]
    public async Task StaffListMasksPhonesAndMarksWhoSheCanEdit()
    {
        var a = await NewAssistant();
        var list = await Assistant.List(a);
        Assert.Equal(await Db.Employees.CountAsync(), list.Items.Count);
        Assert.All(list.Items, x => Assert.Contains("****", x.Phone));
        Assert.Equal(new[] { Position.Engineer, Position.Sales, Position.SalesManager, Position.Supervisor }, list.Positions.Select(p => p.Key));
        Assert.Contains("总经办", list.Departments);

        Assert.False(list.Items.Single(x => x.Id == a.Id).Editable);                  // 自己
        Assert.False(list.Items.Single(x => x.Name == "赵主管").Editable);            // 管理员
        Assert.True(list.Items.Single(x => x.Name == "王工").Editable);
    }

    [Fact]
    public async Task AssistantChangesPositionDepartmentAndDisablesAnOrdinaryAccount()
    {
        var a = await NewAssistant();
        var wang = Emp("王工");
        var saved = await Assistant.Update(wang.Id, new StaffUpdateRequest { Position = Position.Sales, Department = "销售部门", CanApprove = true }, a);
        Assert.Equal((Position.Sales, "销售部门", true, true), (saved.Position, saved.Department, saved.CanApprove, saved.Enabled));
        var e = await Db.Employees.AsNoTracking().SingleAsync(x => x.Id == wang.Id);
        Assert.Equal((Role.Sales, false, wang.Phone, wang.Name), (e.Role, e.IsAdmin, e.Phone, e.Name));
        Assert.True(e.TokenVersion > wang.TokenVersion); // 岗位变了，旧登录失效

        saved = await Assistant.Update(wang.Id, new StaffUpdateRequest { Enabled = false }, a);
        Assert.False(saved.Enabled);
        Assert.Equal(Position.Sales, saved.Position); // 没传的不动
    }

    [Fact]
    public async Task AssistantCannotTouchPrivilegedAccountsOrHandOutPrivilegedPositions()
    {
        var a = await NewAssistant();
        await Fails(40300, "不能改自己的账号", () => Assistant.Update(a.Id, new StaffUpdateRequest { Enabled = false }, a));
        await Fails(40300, "这个账号要到电脑后台才能改", () => Assistant.Update(Emp("赵主管").Id, new StaffUpdateRequest { Enabled = false }, a));
        foreach (var p in new[] { Position.Admin, Position.GeneralManager, Position.Assistant })
            await Fails(40000, "这个岗位要到电脑后台设置", () => Assistant.Update(Emp("王工").Id, new StaffUpdateRequest { Position = p }, a));
        Assert.Equal(Position.Engineer, Emp("王工").DisplayPosition);
    }

    [Fact]
    public async Task HoursExportPutsStatSheetsBeforeTheRawSheet()
    {
        var wang = U("王工");
        var id = await NewAccepted("统计客户");
        await Arrive(wang, id);
        Tick(120);
        await Leave(wang, id);
        Tick(60 * 24);
        await Arrive(wang, id); // 第二天到场后没打离场卡
        Tick(60 * 24 * 2);

        using var wb = new XLWorkbook(new MemoryStream(await Admin.ExportHours(2026, 11)));
        Assert.Equal(new[] { "汇总", "每日统计", "按客户", "异常", AdminService.RawHoursSheet }, wb.Worksheets.Select(w => w.Name));

        var sum = wb.Worksheet("汇总");
        var row = sum.RowsUsed().Single(r => r.Cell(1).GetString() == "王工");
        Assert.Equal(2.0, row.Cell(2).GetDouble());   // 本月工时
        Assert.Equal(2, (int)row.Cell(3).GetDouble()); // 出差天数
        Assert.Equal(2, (int)row.Cell(4).GetDouble()); // 到场次数
        Assert.Equal(1, (int)row.Cell(5).GetDouble()); // 工单数
        Assert.Equal(1, (int)row.Cell(7).GetDouble()); // 缺卡
        Assert.Equal("合计", sum.LastRowUsed()!.Cell(1).GetString());

        var daily = wb.Worksheet("每日统计");
        Assert.Equal("6日", daily.Cell(1, 7).GetString());
        Assert.Equal(2.0, daily.RowsUsed().Single(r => r.Cell(1).GetString() == "王工").Cell(7).GetDouble());
        Assert.Equal("合计(小时)", daily.Cell(1, 32).GetString()); // 11 月 30 天

        Assert.Equal(2, (int)wb.Worksheet("按客户").RowsUsed().Single(r => r.Cell(1).GetString() == "统计客户").Cell(2).GetDouble());
        var bad = wb.Worksheet("异常").RowsUsed().Skip(1).Where(r => r.Cell(4).GetString() == "统计客户").ToList();
        Assert.Contains(bad, r => r.Cell(1).GetString() == "缺离场卡" && r.Cell(2).GetString() == "王工");

        // 只导一个人：别人的不在里面
        using var one = new XLWorkbook(new MemoryStream(await Admin.ExportHours(2026, 11, new[] { 999999 })));
        Assert.DoesNotContain(one.Worksheet(AdminService.RawHoursSheet).RowsUsed().Skip(1), r => r.Cell(1).GetString() == "王工");
    }

    [Fact]
    public async Task OrdersExportPutsStatSheetsBeforeTheRawSheet()
    {
        var before = await Db.Orders.CountAsync(o => o.Status != OrderStatus.Voided);
        var pendingBefore = await Db.Orders.CountAsync(o => o.Status == OrderStatus.Pending);
        var closedBefore = await Db.Orders.CountAsync(o => o.Status == OrderStatus.Closed);
        await NewPending("台账甲");
        var id = await NewAccepted("台账乙");
        var wang = U("王工");
        await Arrive(wang, id);
        Tick(90);
        await Leave(wang, id);

        using var wb = new XLWorkbook(new MemoryStream(await Admin.ExportOrders(null, null, null)));
        Assert.Equal(new[] { "总览", "按工程师", "按建单人", "按客户", "收费明细", AdminService.RawOrdersSheet }, wb.Worksheets.Select(w => w.Name));

        var ov = wb.Worksheet("总览");
        string Val(string key) => ov.RowsUsed().First(r => r.Cell(1).GetString() == key).Cell(2).GetString();
        Assert.Equal((before + 2).ToString(), Val("建单数"));
        Assert.Equal(closedBefore.ToString(), Val("已闭环"));
        Assert.Equal((before + 2 - closedBefore).ToString(), Val("还没闭环"));
        Assert.Equal((pendingBefore + 1).ToString(), Val("待认领"));

        var eng = wb.Worksheet("按工程师");
        Assert.True(eng.RowsUsed().Single(r => r.Cell(1).GetString() == "王工").Cell(2).GetDouble() >= 1);
        Assert.True(eng.RowsUsed().Single(r => r.Cell(1).GetString() == "（还没人接）").Cell(2).GetDouble() >= 1);
        Assert.True(wb.Worksheet("按建单人").RowsUsed().Single(r => r.Cell(1).GetString() == "王敏").Cell(2).GetDouble() >= 2);
        Assert.Equal(1.5, wb.Worksheet("按客户").RowsUsed().Single(r => r.Cell(1).GetString() == "台账乙").Cell(4).GetDouble());

        // 原始台账还是一张工单一行，列没动
        var raw = wb.Worksheet(AdminService.RawOrdersSheet);
        Assert.Equal("项目编号", raw.Cell(1, 1).GetString());
        Assert.Equal(before + 2, raw.RowsUsed().Count() - 1);
    }

    [Fact]
    public async Task AssistantLogsInToThePcConsoleAndIsTreatedAsAnAdminThere()
    {
        var a = await NewAssistant();
        var emp = await Db.Employees.SingleAsync(x => x.Id == a.Id);
        emp.PasswordHash = PasswordPolicy.Hash(emp, "Abcd1234");
        await Db.SaveChangesAsync();
        Db.ChangeTracker.Clear();

        var tokens = new TokenService(Options.Create(new JwtOptions { Key = "test-key-0123456789-0123456789-0123456789" }));
        var pwd = new PasswordService(Db, tokens, View, new LoginThrottle(Clock));
        var r = await pwd.Login(new PasswordLoginRequest { Phone = "13900008888", Password = "Abcd1234" });
        Assert.True(r.User.IsAdmin);                       // 电脑后台靠这个放行
        Assert.Equal(Role.Assistant, r.User.Role);         // 账号本身还是助理
        var jwt = new System.IdentityModel.Tokens.Jwt.JwtSecurityTokenHandler().ReadJwtToken(r.Token);
        Assert.Equal("1", jwt.Claims.Single(c => c.Type == ClaimsExtensions.ConsoleClaim).Value);
        Assert.Equal("Assistant", jwt.Claims.Single(c => c.Type == ClaimsExtensions.RoleClaim).Value);
        Assert.False((await Db.Employees.AsNoTracking().SingleAsync(x => x.Id == a.Id)).IsAdmin); // 库里没有变成管理员

        // 小程序登录拿到的令牌没有这个标记
        Assert.Equal("0", new System.IdentityModel.Tokens.Jwt.JwtSecurityTokenHandler().ReadJwtToken(tokens.CreateUserToken(emp)).Claims
            .Single(c => c.Type == ClaimsExtensions.ConsoleClaim).Value);

        // 电脑后台里她是「有管理员权限的售后主管」：/api/me 也告诉前端 isAdmin
        var console = new CurrentUser(a.Id, Role.Supervisor, false, true);
        Assert.True((await Home.Me(console)).User.IsAdmin);
        Assert.False((await Home.Me(a)).User.IsAdmin);     // 小程序里不是

        // 能打开自己的账号保存，但不能改自己的岗位、停用自己
        await Admin.UpdateEmployee(a.Id, new EmployeeUpdateRequest { Name = "李助理", Phone = "13900008888", Position = Position.Assistant, Department = "总经办", Enabled = true }, console);
        await Fails(40900, "不能停用自己、修改自己的角色或取消自己的管理员权限",
            () => Admin.UpdateEmployee(a.Id, new EmployeeUpdateRequest { Name = "李助理", Phone = "13900008888", Position = Position.Supervisor, Department = "总经办", Enabled = true }, console));
        // 普通没有管理员权限的人还是进不了电脑后台
        var wang = await Db.Employees.SingleAsync(x => x.Name == "王工");
        wang.PasswordHash = PasswordPolicy.Hash(wang, "Abcd1234");
        await Db.SaveChangesAsync();
        await Fails(40300, "该账号没有电脑后台的管理员权限", () => pwd.Login(new PasswordLoginRequest { Phone = wang.Phone, Password = "Abcd1234" }));
    }

    [Fact]
    public async Task AssistantPositionCannotBeHandedOutFromTheMiniProgramApproval()
    {
        var tokens = new TokenService(Options.Create(new JwtOptions { Key = "test-key-0123456789-0123456789-0123456789" }));
        var accounts = new AccountService(Db, new FakeWx(), tokens, View, new LoginThrottle(Clock), new RegisterThrottle(Clock), Clock,
            NullLogger<AccountService>.Instance, Subscribe);
        Db.Registrations.Add(new Registration { Name = "新人", Phone = "13700001111", PasswordHash = "x", SubmittedAt = Clock.Now });
        await Db.SaveChangesAsync();
        var reg = await Db.Registrations.SingleAsync(r => r.Phone == "13700001111");
        await Fails(40000, "总经理助理岗位请到电脑后台设置",
            () => accounts.Approve(reg.Id, new RegistrationApproveRequest { Position = Position.Assistant, Department = "总经办" }, Sup, allowAdmin: false));
    }
}
