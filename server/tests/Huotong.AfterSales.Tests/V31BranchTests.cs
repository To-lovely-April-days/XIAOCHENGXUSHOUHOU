using Huotong.AfterSales.Api.Data;
using Huotong.AfterSales.Api.Domain;
using Huotong.AfterSales.Api.Dtos;
using Huotong.AfterSales.Api.Infrastructure;
using Huotong.AfterSales.Api.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace Huotong.AfterSales.Tests;

/// <summary>
/// v2.27 分公司：种子数据里的人和工单都放进「一分」，另建「二分」和它自己的主管 / 销售 / 销售主管 / 工程师。
/// 每个用例用 As(名字) 切换「现在是谁登录」（和线上每次请求校验令牌时做的事一样）。
/// </summary>
public sealed class V31BranchTests : V11TestBase
{
    private const string Pwd = "Abcd1234";
    private readonly BranchService _branches;
    private readonly AccountService _acc;
    private readonly CustomerService _customers;
    private readonly HandoverService _handover;
    private readonly int _a;
    private readonly int _b;
    private readonly CurrentUser _hq;

    private sealed class FakeWx : IWeChatService
    {
        public Task<string> Code2Session(string code) => Task.FromResult("openid-" + code);
        public Task<string> GetPhoneNumber(string code) => Task.FromResult("");
    }

    public V31BranchTests()
    {
        _branches = new BranchService(Db, Clock, View);
        var tokens = new TokenService(Options.Create(new JwtOptions { Key = "test-key-0123456789-0123456789-0123456789" }));
        _acc = new AccountService(Db, new FakeWx(), tokens, View, new LoginThrottle(Clock), new RegisterThrottle(Clock), Clock,
            NullLogger<AccountService>.Instance);
        _customers = new CustomerService(Db, Clock, View);
        _handover = new HandoverService(Db, View, Clock);

        // 总部管理员
        var hq = Admin.CreateEmployee(New("总部管理员", "13755550000", Position.Admin)).GetAwaiter().GetResult();
        _hq = new CurrentUser(hq.Id, Role.Supervisor, false, true, null);
        _a = _branches.Create(new BranchSaveRequest { Name = "一分" }, _hq).GetAwaiter().GetResult().Id;
        _b = _branches.Create(new BranchSaveRequest { Name = "二分" }, _hq).GetAwaiter().GetResult().Id;
        // 种子里的人（主管、工程师、销售）和工单、客户都归一分
        Db.Database.ExecuteSqlRaw($"UPDATE Employees SET BranchId = {_a} WHERE Id <> {hq.Id}");
        Db.Database.ExecuteSqlRaw($"UPDATE WorkOrders SET BranchId = {_a}");
        Db.Database.ExecuteSqlRaw($"UPDATE Customers SET BranchId = {_a}");
        Admin.CreateEmployee(New("二分主管", "13755550001", Position.Supervisor, _b)).GetAwaiter().GetResult();
        Admin.CreateEmployee(New("二分销售", "13755550002", Position.Sales, _b)).GetAwaiter().GetResult();
        Admin.CreateEmployee(New("二分销售主管", "13755550003", Position.SalesManager, _b)).GetAwaiter().GetResult();
        Admin.CreateEmployee(New("二分工程师", "13755550004", Position.Engineer, _b)).GetAwaiter().GetResult();
        Db.ChangeTracker.Clear();
    }

    private static EmployeeCreateRequest New(string name, string phone, Position position, int? branchId = null, bool? admin = null) => new()
    {
        Name = name, Phone = phone, Position = position, BranchId = branchId, IsAdmin = admin, Password = Pwd,
        Department = position is Position.Sales or Position.SalesManager ? "销售部门" : position == Position.Admin ? "总经办" : "售后部门"
    };

    /// <summary>切换登录人：算出他的分公司范围，返回带分公司的 CurrentUser</summary>
    private CurrentUser As(string name)
    {
        Db.ChangeTracker.Clear();
        Db.SetBranchScope(null);
        View.ForgetBranchNames();
        var e = Emp(name);
        Db.ApplyBranchScope(e.Id, e.Role, e.BranchId).GetAwaiter().GetResult();
        return new CurrentUser(e.Id, e.Role, e.IsSalesManager, e.IsAdmin, e.BranchId);
    }

    private CurrentUser Hq()
    {
        Db.ChangeTracker.Clear();
        Db.SetBranchScope(null);
        View.ForgetBranchNames();
        return _hq;
    }

    private async Task<List<OrderListItem>> All(CurrentUser u) =>
        (await Orders.Query(new OrderQuery { PageSize = 200 }, u)).Items;

    private int? BranchOf(int orderId) =>
        Db.Orders.IgnoreQueryFilters().AsNoTracking().Where(o => o.Id == orderId).Select(o => o.BranchId).Single();

    // ---------- 工单归属和谁看得到 ----------

    [Fact]
    public async Task OrderBelongsToCreatorsBranchAndOtherBranchCannotSeeIt()
    {
        var id = (await Orders.Create(NewOrder("二分客户"), As("二分销售"))).Id;
        Assert.Equal(_b, BranchOf(id));

        // 二分自己的主管看得到，而且只看得到二分的
        var mine = await All(As("二分主管"));
        Assert.Contains(mine, o => o.Id == id);
        Assert.All(mine, o => Assert.Equal(_b, o.BranchId));
        Assert.Equal("二分", mine.Single(o => o.Id == id).BranchName);

        // 一分的主管、销售、工程师都看不到，直接打开也是「不存在」
        var sup = As("赵主管");
        Assert.DoesNotContain(await All(sup), o => o.Id == id);
        await Assert.ThrowsAsync<BizException>(() => View.BuildDetail(id, sup));
        Assert.DoesNotContain((await Orders.Hall(null, As("王工"))).Items, o => o.Id == id);

        // 总部全看得到
        var all = await All(Hq());
        Assert.Contains(all, o => o.Id == id);
        Assert.Contains(all, o => o.BranchId == _a);
    }

    [Fact]
    public async Task CreatorCannotPutOrderIntoAnotherBranch()
    {
        var r = NewOrder("越界客户");
        r.BranchId = _a;
        await Fails(40300, "只能选自己所在的分公司", () => Orders.Create(r, As("二分销售")));
    }

    [Fact]
    public async Task HeadquartersMustPickBranchWhenCreating()
    {
        await Fails(40000, "请选择这张工单所属的分公司", () => Orders.Create(NewOrder("总部建的"), Hq()));
        var r = NewOrder("总部建的");
        r.BranchId = _b;
        var id = (await Orders.Create(r, Hq())).Id;
        Assert.Equal(_b, BranchOf(id));
        Assert.Contains(await All(As("二分主管")), o => o.Id == id);
    }

    // ---------- 跨分公司指派 ----------

    [Fact]
    public async Task CrossBranchAssigneeWorksAndHisSupervisorOnlyWatches()
    {
        var id = await NewPending("一分客户");
        Assert.Equal(_a, BranchOf(id));
        var eng = Emp("二分工程师");
        await Orders.Assign(id, new AssignRequest { EngineerId = eng.Id }, As("赵主管"));

        // 被派过去的二分工程师：看得到、能照常干活
        var me = As("二分工程师");
        var mine = (await Orders.Mine(me, null)).Items;
        var item = mine.Single(o => o.Id == id);
        Assert.True(item.OtherBranch);
        Assert.Equal("一分", item.BranchName);
        await Arrive(me, id); // 到场打卡，工单自动开始
        Assert.Equal(OrderStatus.InProgress, (await View.BuildDetail(id, me)).Status);

        // 他的主管（二分）：只看到这一张一分的单，只能看不能操作
        var bSup = As("二分主管");
        var seen = await All(bSup);
        Assert.Single(seen, o => o.BranchId == _a);
        var d = await View.BuildDetail(id, bSup);
        Assert.True(d.OtherBranch);
        Assert.Empty(d.Actions);
        // 接口入口先拦一次；就算绕过入口直接改，保存时也拦得住
        Assert.Equal(AppDbContext.ForeignDenied, (await Biz(() => Db.EnsureCanModifyOrder(id))).Message);
        var tracked = await Db.Orders.SingleAsync(o => o.Id == id);
        tracked.Status = OrderStatus.Voided;
        Db.StatusLogs.Add(new StatusLog { OrderId = id, ActorId = bSup.Id, Text = "不该写进去", ToStatus = OrderStatus.Voided, Time = Clock.Now });
        var ex = await Biz(() => Db.SaveChangesAsync());
        Assert.Equal(AppDbContext.ForeignDenied, ex.Message);
        Db.ChangeTracker.Clear();
        Assert.Equal(OrderStatus.InProgress, Db.Orders.IgnoreQueryFilters().AsNoTracking().Single(o => o.Id == id).Status);
        Assert.Equal(eng.Id, Db.Orders.IgnoreQueryFilters().AsNoTracking().Single(o => o.Id == id).AssigneeId);

        // 二分的销售没参与，看不到
        Assert.DoesNotContain((await Orders.Created(As("二分销售主管"), null)).Items, o => o.Id == id);

        // 单子还是一分的，一分主管照常能操作
        var aSup = As("赵主管");
        Assert.NotEmpty((await View.BuildDetail(id, aSup)).Actions);
        Assert.False((await View.BuildDetail(id, aSup)).OtherBranch);
    }

    [Fact]
    public async Task EngineerListDefaultsToOwnBranchAndCanShowAll()
    {
        var sup = As("赵主管");
        var own = await Home.Engineers(sup);
        Assert.NotEmpty(own);
        Assert.All(own, e => Assert.Equal(_a, e.User.BranchId));
        Assert.DoesNotContain(own, e => e.User.Name == "二分工程师");

        var all = await Home.Engineers(sup, allBranches: true);
        var other = all.Single(e => e.User.Name == "二分工程师");
        Assert.True(other.OtherBranch);
        Assert.Equal("二分", other.User.BranchName);
        Assert.False(all.First().OtherBranch); // 本分公司的排前面
        Assert.Equal(all.Count - 1, all.IndexOf(other));
    }

    [Fact]
    public async Task OtherBranchEngineerLoadCountsHisRealWork()
    {
        // 二分工程师手上有一张二分的单：一分主管看不到这张单，但「手上几张」要算对
        var id = (await Orders.Create(NewOrder("二分客户"), As("二分销售"))).Id;
        await Orders.Claim(id, As("二分工程师"));
        var all = await Home.Engineers(As("赵主管"), allBranches: true);
        Assert.Equal(1, all.Single(e => e.User.Name == "二分工程师").AcceptedCount);
    }

    // ---------- 销售只在本分公司里找 ----------

    [Fact]
    public async Task SalesListAndShareStayInsideTheOrdersBranch()
    {
        var own = await Home.Sales(As("王工"));
        Assert.NotEmpty(own);
        Assert.All(own, s => Assert.Equal(_a, s.BranchId));

        // 一分的单派给了二分工程师：他选销售时拿到的是一分的销售
        var id = await NewPending("一分客户");
        await Orders.Assign(id, new AssignRequest { EngineerId = Emp("二分工程师").Id }, As("赵主管"));
        var me = As("二分工程师");
        Assert.All(await Home.Sales(me, id), s => Assert.Equal(_a, s.BranchId));
        Assert.All(await Home.Sales(me), s => Assert.Equal(_b, s.BranchId));

        // 建单时分享给别的分公司的销售：不行
        var r = NewOrder("主管建的");
        r.ShareSalesId = Emp("二分销售").Id;
        await Fails(40000, "只能分享给这张工单所属分公司的销售", () => Orders.Create(r, As("赵主管")));
    }

    [Fact]
    public async Task SupervisorsToNotifyAreOwnBranchPlusHeadquarters()
    {
        Hq();
        var forB = await Db.Employees.SupervisorsOf(_b).Select(e => e.Name).ToListAsync();
        Assert.Contains("二分主管", forB);
        Assert.Contains("总部管理员", forB);
        Assert.DoesNotContain("赵主管", forB);
        var salesB = await Db.Employees.OfBranch(_b).Where(e => e.Role == Role.Sales).Select(e => e.Name).ToListAsync();
        Assert.Equal(new[] { "二分销售", "二分销售主管" }, salesB.OrderBy(x => x.Length).ToArray());
    }

    // ---------- 客户 ----------

    [Fact]
    public async Task CustomersStayInTheirBranch()
    {
        var b = As("二分销售");
        await _customers.Create(new SaveCustomerRequest { Name = "二分的客户", ContactName = "李", ContactPhone = "13800001111", Address = "南京市", ProjectNo = "P-B1" }, b);
        Assert.Contains(await _customers.List(b, null), c => c.Name == "二分的客户");
        Assert.Equal(_b, Db.Customers.IgnoreQueryFilters().AsNoTracking().Single(c => c.Name == "二分的客户").BranchId);
        Assert.DoesNotContain(await _customers.List(As("王敏"), null), c => c.Name == "二分的客户");
    }

    // ---------- 账号管理 ----------

    [Fact]
    public async Task BranchAdminManagesOnlyOwnBranch()
    {
        As("赵主管"); // 种子里的主管带管理员权限，现在归一分
        var list = await Admin.Employees();
        Assert.All(list, e => Assert.Equal(_a, e.BranchId));

        // 他建的人自动进一分；想建到二分、建总部岗位都不行
        var created = await Admin.CreateEmployee(New("一分新人", "13755551001", Position.Engineer));
        Assert.Equal((_a, "一分"), (created.BranchId, created.BranchName));
        await Fails(40300, "只能选自己所在的分公司", () => Admin.CreateEmployee(New("越界", "13755551002", Position.Engineer, _b)));
        await Fails(40300, "管理员、总经理、总经理助理属于总部，只能由总部的管理员设置",
            () => Admin.CreateEmployee(New("越权", "13755551003", Position.Assistant)));

        // 改别的分公司的人：不行
        var other = Emp("二分工程师");
        await Fails(40300, "只能管理本分公司的账号", () => Admin.UpdateEmployee(other.Id,
            new EmployeeUpdateRequest { Name = other.Name, Phone = other.Phone, Position = Position.Engineer, Department = other.Department }, As("赵主管")));
        await Fails(40300, "只能管理本分公司的账号", () => Admin.Unbind(other.Id));
    }

    [Fact]
    public async Task HeadquartersMovesPeopleBetweenBranches()
    {
        var hq = Hq();
        var wang = Emp("王工");
        // 没传分公司 = 不动
        var same = await Admin.UpdateEmployee(wang.Id,
            new EmployeeUpdateRequest { Name = wang.Name, Phone = wang.Phone, Position = Position.Engineer, Department = wang.Department }, hq);
        Assert.Equal(_a, same.BranchId);
        // 调到二分
        var moved = await Admin.UpdateEmployee(wang.Id,
            new EmployeeUpdateRequest { Name = wang.Name, Phone = wang.Phone, Position = Position.Engineer, Department = wang.Department, BranchId = _b }, hq);
        Assert.Equal((_b, "二分"), (moved.BranchId, moved.BranchName));
        // 普通岗位不能放总部；新建时有两个分公司必须选
        await Fails(40000, "只有带管理员权限的账号可以放在总部，其他人请选一个分公司", () => Admin.UpdateEmployee(wang.Id,
            new EmployeeUpdateRequest { Name = wang.Name, Phone = wang.Phone, Position = Position.Engineer, Department = wang.Department, BranchId = BranchRules.Hq }, hq));
        await Fails(40000, "请选择这个人所属的分公司", () => Admin.CreateEmployee(New("没选", "13755552001", Position.Sales)));
        // 总部岗位固定在总部，传了分公司也忽略
        var gm = await Admin.CreateEmployee(New("新总经理", "13755552002", Position.GeneralManager, _b));
        Assert.Null(gm.BranchId);
        Assert.Equal("总部", gm.BranchName);
        // 带管理员权限的售后主管可以放回总部
        var zhao = Emp("赵主管");
        var back = await Admin.UpdateEmployee(zhao.Id,
            new EmployeeUpdateRequest { Name = zhao.Name, Phone = zhao.Phone, Position = Position.Supervisor, Department = "售后部门", IsAdmin = true, BranchId = BranchRules.Hq }, hq);
        Assert.Null(back.BranchId);
    }

    [Fact]
    public async Task MovedEngineerKeepsOldOrdersButSeesNewBranch()
    {
        var id = await NewAccepted("一分老单");
        var wang = Emp("王工");
        await Admin.UpdateEmployee(wang.Id,
            new EmployeeUpdateRequest { Name = wang.Name, Phone = wang.Phone, Position = Position.Engineer, Department = wang.Department, BranchId = _b }, Hq());
        var me = As("王工");
        // 手上的老单还在（单子仍归一分），抢单大厅换成二分的
        Assert.Contains((await Orders.Mine(me, null)).Items, o => o.Id == id && o.OtherBranch);
        Assert.Equal(_a, BranchOf(id));
        var hall = (await Orders.Hall(null, me)).Items;
        Assert.All(hall, o => Assert.Equal(_b, o.BranchId));
    }

    // ---------- 分公司管理 ----------

    [Fact]
    public async Task OnlyHeadquartersAdminsManageBranches()
    {
        await Fails(40300, "只有总部的管理员可以管理分公司", () => _branches.List(As("赵主管")));
        await Fails(40300, "只有总部的管理员可以管理分公司", () => _branches.Create(new BranchSaveRequest { Name = "三分" }, As("二分主管")));

        var hq = Hq();
        await Fails(40900, "已经有同名的分公司了", () => _branches.Create(new BranchSaveRequest { Name = " 一分 " }, hq));
        await Fails(40000, "「总部」是保留的名字，请换一个", () => _branches.Create(new BranchSaveRequest { Name = "总部" }, hq));

        var list = await _branches.List(hq);
        var b = list.Items.Single(x => x.Id == _b);
        Assert.Equal(4, b.People);
        Assert.Equal("售后主管 1 · 销售主管 1 · 销售 1 · 售后工程师 1", b.PeopleText);
        Assert.True(b.HasSupervisor && b.HasSalesManager);
        Assert.Equal(0, list.Unassigned);
        Assert.Equal(1, list.HeadquartersPeople);
        Assert.Equal(Db.Orders.Count(o => o.Status != OrderStatus.Voided), list.Items.Single(x => x.Id == _a).TotalOrders);

        // 里面还有人：不能停用、不能删
        await Fails(40900, "这个分公司还有 4 个在职的人，先把他们调到别的分公司再停用", () => _branches.Update(_b, new BranchSaveRequest { Enabled = false }, hq));
        await Fails(40900, "这个分公司已经有人或工单了，不能删除，可以改成停用", () => _branches.Delete(_b, hq));

        // 空的：改名、停用、删除都行；停用后不能再往里放人
        var c = await _branches.Create(new BranchSaveRequest { Name = "三分" }, hq);
        Assert.Equal("华南", (await _branches.Update(c.Id, new BranchSaveRequest { Name = "华南" }, hq)).Name);
        Assert.False((await _branches.Update(c.Id, new BranchSaveRequest { Enabled = false }, hq)).Enabled);
        await Fails(40000, "「华南」已停用，请选别的分公司", () => Admin.CreateEmployee(New("新人", "13755553001", Position.Engineer, c.Id)));
        Assert.DoesNotContain(await _branches.Options(), o => o.Id == c.Id);
        await _branches.Delete(c.Id, hq);
        Assert.Equal(2, (await _branches.List(hq)).Items.Count);

        // 有分公司的人拿下拉选项只拿到自己那一个
        Assert.Equal(new[] { _b }, (await _branches.Options(As("二分销售"))).Select(o => o.Id).ToArray());
    }

    // ---------- 注册审批 ----------

    [Fact]
    public async Task RegistrationGoesToChosenBranchApprover()
    {
        Hq();
        await _acc.Register(new RegisterRequest { Name = "想进二分", Phone = "13755554001", Password = Pwd, Code = "c1", BranchId = _b });
        await _acc.Register(new RegisterRequest { Name = "没选的", Phone = "13755554002", Password = Pwd, Code = "c2" });

        // 一分的审批人：只看到没选分公司的那条
        As("赵主管");
        var a = (await _acc.List()).Items.Where(x => x.Status == RegistrationStatus.Pending).Select(x => x.Name).ToList();
        Assert.Equal(new[] { "没选的" }, a.ToArray());

        // 二分的主管：两条都看到；他批的人固定进二分（就算请求里写了一分）
        var bSup = As("二分主管");
        var list = (await _acc.List()).Items.Where(x => x.Status == RegistrationStatus.Pending).ToList();
        Assert.Equal(2, list.Count);
        var reg = list.Single(x => x.Name == "想进二分");
        Assert.Equal("二分", reg.BranchName);
        await _acc.Approve(reg.Id, new RegistrationApproveRequest { Position = Position.Engineer, Department = "售后部门", BranchId = _a }, bSup, allowAdmin: false);
        Assert.Equal(_b, Emp("想进二分").BranchId);

        // 总部审批：没另选就用申请人自己填的；两个分公司又都没填 → 让他选
        var hq = Hq();
        var other = (await _acc.List()).Items.Single(x => x.Name == "没选的");
        await Fails(40000, "请选择这个人所属的分公司",
            () => _acc.Approve(other.Id, new RegistrationApproveRequest { Position = Position.Sales, Department = "销售部门" }, hq));
        await _acc.Approve(other.Id, new RegistrationApproveRequest { Position = Position.Sales, Department = "销售部门", BranchId = _a }, hq);
        Assert.Equal(_a, Emp("没选的").BranchId);
    }

    // ---------- 报表、转接 ----------

    [Fact]
    public async Task ReportsAndTeamListsAreScoped()
    {
        As("赵主管");
        var hours = await Reports.Hours(Clock.Now.Year, Clock.Now.Month);
        Assert.DoesNotContain(hours.Engineers, e => e.Engineer.Name == "二分工程师");
        Assert.NotEmpty(hours.Engineers);

        As("二分销售主管");
        var team = await _handover.Team();
        Assert.Equal(new[] { "二分销售", "二分销售主管" }, team.Select(t => t.Sales.Name).OrderBy(x => x.Length).ToArray());

        // 转接只能给本分公司的销售
        var from = Emp("二分销售");
        var info = await _handover.Info(from.Id);
        Assert.Equal(new[] { "二分销售主管" }, info.Candidates.Select(c => c.Sales.Name).ToArray());
        await Fails(40000, "只能转接给本分公司的销售",
            () => _handover.Handover(from.Id, new SalesHandoverRequest { ToId = Emp("王敏").Id, OpenOrders = true }, As("二分销售主管")));
    }

    [Fact]
    public async Task NoBranchesMeansNothingChanges()
    {
        // 把分公司全拿掉：和升级前一样，谁都不用选分公司，界面上也不显示分公司名
        Hq();
        Db.Database.ExecuteSqlRaw("UPDATE Employees SET BranchId = NULL; UPDATE WorkOrders SET BranchId = NULL; UPDATE Customers SET BranchId = NULL; DELETE FROM Branches;");
        var u = As("王敏");
        Assert.Null(u.BranchId);
        var d = await Orders.Create(NewOrder("老样子"), u);
        Assert.Null(BranchOf(d.Id));
        Assert.Equal("", d.BranchName);
        Assert.Equal("", View.Brief(Emp("王敏")).BranchName);
        Assert.False(d.OtherBranch);
    }
}
