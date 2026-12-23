using Huotong.AfterSales.Api.Domain;
using Microsoft.EntityFrameworkCore;

namespace Huotong.AfterSales.Api.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

    /// <summary>
    /// v2.25 测试数据和正式数据分开：null = 不分（启动、登录、命令行、单元测试）；true = 当前是测试账号，只看测试数据；
    /// false = 当前是正式账号，看不到测试账号、测试工单、测试客户。每次请求在校验登录令牌时设置（Program.cs）。
    /// </summary>
    public bool? DemoView { get; set; }

    // ---------- v2.27 分公司 ----------
    /// <summary>
    /// 当前这次请求只能看哪个分公司；null = 不限（总部的人、启动、登录、命令行、单元测试）。
    /// 每次请求在校验登录令牌时由 ApplyBranchScope 设置。
    /// </summary>
    public int? BranchScope { get; private set; }
    /// <summary>
    /// 别的分公司的工单里，当前用户也该看到的那几张：自己是负责人 / 协助人 / 待接手人 / 已退出的人 / 打过卡的；
    /// 售后主管再加上「本分公司的工程师参与的」。跨分公司指派本来就少，所以是个很短的名单，每次请求算一次。
    /// </summary>
    public List<int> ExtraOrderIds { get; private set; } = new();
    /// <summary>当前用户不是工程师（售后主管 / 销售 / 销售主管）：别的分公司的工单只能看不能改，保存时统一拦</summary>
    private bool _foreignReadOnly;

    public const string ForeignDenied = "这张工单属于其他分公司，只能查看，不能操作";

    /// <summary>按当前登录人设置分公司范围。branchId 为 null（总部）时不限制。</summary>
    public async Task ApplyBranchScope(int userId, Role role, int? branchId)
    {
        BranchScope = null;
        ExtraOrderIds = new();
        _foreignReadOnly = false;
        if (branchId == null) return;
        var b = branchId.Value;
        var supervisor = role == Role.Supervisor;
        // 这里要跨过分公司过滤去找，但测试 / 正式的隔离不能跨
        var demo = DemoView;
        var ids = await Orders.IgnoreQueryFilters()
            .Where(o => o.DeletedAt == null && (demo == null || o.IsDemo == demo) && o.BranchId != b)
            .Where(o => o.AssigneeId == userId || o.PendingTransferToId == userId
                        || o.Assistants.Any(a => a.EngineerId == userId)
                        || o.Exits.Any(x => x.EngineerId == userId)
                        || o.Punches.Any(p => p.EngineerId == userId)
                        || (supervisor && (o.Assignee!.BranchId == b
                                           || o.Assistants.Any(a => a.Engineer!.BranchId == b)
                                           || o.Exits.Any(x => x.Engineer!.BranchId == b)
                                           || o.Punches.Any(p => p.Engineer!.BranchId == b))))
            .Select(o => o.Id).ToListAsync();
        ExtraOrderIds = ids;
        BranchScope = b;
        _foreignReadOnly = role != Role.Engineer;
    }

    /// <summary>单元测试 / 命令行用：直接指定范围</summary>
    public void SetBranchScope(int? branchId, IEnumerable<int>? extraOrderIds = null, bool foreignReadOnly = false)
    {
        BranchScope = branchId;
        ExtraOrderIds = extraOrderIds?.ToList() ?? new();
        _foreignReadOnly = branchId != null && foreignReadOnly;
    }

    /// <summary>
    /// 动一张工单之前先问一句：售后主管 / 销售对别的分公司的工单只能看。
    /// 保存时 GuardForeignOrders 还会再拦一次，这里是为了第一时间给出明白的提示（不然会先冒出别的业务提示）。
    /// </summary>
    public async Task EnsureCanModifyOrder(int orderId)
    {
        if (BranchScope == null || !_foreignReadOnly) return;
        var scope = BranchScope;
        if (await Orders.IgnoreQueryFilters().AnyAsync(o => o.Id == orderId && o.BranchId != scope && ExtraOrderIds.Contains(o.Id)))
            throw BizException.Forbidden(ForeignDenied);
    }

    // 跨过分公司过滤、但不跨测试 / 正式隔离的查询：只用在「算别的分公司工程师手上有多少活」这种只出数字的地方
    public IQueryable<WorkOrder> OrdersAllBranches => Orders.IgnoreQueryFilters().Where(o => o.DeletedAt == null && (DemoView == null || o.IsDemo == DemoView));
    public IQueryable<Punch> PunchesAllBranches => Punches.IgnoreQueryFilters().Where(p => p.Order!.DeletedAt == null && (DemoView == null || p.Order!.IsDemo == DemoView));
    public IQueryable<OrderAssistant> AssistantsAllBranches => OrderAssistants.IgnoreQueryFilters().Where(a => a.Order!.DeletedAt == null && (DemoView == null || a.Order!.IsDemo == DemoView));

    /// <summary>有分公司的人新建的工单 / 客户自动归到他的分公司（服务层已经写了的不动）</summary>
    private void StampBranch()
    {
        if (BranchScope == null) return;
        foreach (var e in ChangeTracker.Entries())
        {
            if (e.State != EntityState.Added) continue;
            if (e.Entity is WorkOrder o) o.BranchId ??= BranchScope;
            else if (e.Entity is Customer c) c.BranchId ??= BranchScope;
        }
    }

    /// <summary>售后主管 / 销售能看到别的分公司的单（本分公司的人被派过去了），但不能改：这一批改动里只要碰到别的分公司的工单就整批拒绝</summary>
    private void GuardForeignOrders()
    {
        if (BranchScope == null || !_foreignReadOnly) return;
        var ids = new HashSet<int>();
        foreach (var e in ChangeTracker.Entries())
        {
            if (e.State is not (EntityState.Added or EntityState.Modified or EntityState.Deleted)) continue;
            switch (e.Entity)
            {
                case WorkOrder o when e.State != EntityState.Added: ids.Add(o.Id); break;
                case Punch x: ids.Add(x.OrderId); break;
                case StatusLog x: ids.Add(x.OrderId); break;
                case OrderAssistant x: ids.Add(x.OrderId); break;
                case WorkLog x: ids.Add(x.OrderId); break;
                case OrderRequest x: ids.Add(x.OrderId); break;
                case OrderCharge x: ids.Add(x.OrderId); break;
                case PriceSuggestion x: ids.Add(x.OrderId); break;
                case FactoryRecord x: ids.Add(x.OrderId); break;
                case OrderDevice x: ids.Add(x.OrderId); break;
                case OrderTransfer x: ids.Add(x.OrderId); break;
                case OrderExit x: ids.Add(x.OrderId); break;
                case StoredFile x when x.OrderId != null: ids.Add(x.OrderId.Value); break;
            }
        }
        ids.Remove(0); // 和新工单一起保存的子记录，外键还没生成
        if (ids.Count == 0) return;
        var scope = BranchScope;
        var list = ids.ToList();
        if (Orders.IgnoreQueryFilters().Any(o => list.Contains(o.Id) && o.BranchId != scope))
            throw BizException.Forbidden(ForeignDenied);
    }

    /// <summary>测试账号新建的工单 / 客户 / 账号自动带上测试标记</summary>
    private void StampDemo()
    {
        if (DemoView != true) return;
        foreach (var e in ChangeTracker.Entries())
        {
            if (e.State != EntityState.Added) continue;
            if (e.Entity is WorkOrder o) o.IsDemo = true;
            else if (e.Entity is Customer c) c.IsDemo = true;
            else if (e.Entity is Employee m) m.IsDemo = true;
            else if (e.Entity is Branch br) br.IsDemo = true;
        }
    }

    public override int SaveChanges(bool acceptAllChangesOnSuccess)
    {
        StampDemo();
        StampBranch();
        GuardForeignOrders();
        return base.SaveChanges(acceptAllChangesOnSuccess);
    }

    public override Task<int> SaveChangesAsync(bool acceptAllChangesOnSuccess, CancellationToken cancellationToken = default)
    {
        StampDemo();
        StampBranch();
        GuardForeignOrders();
        return base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
    }

    public DbSet<Branch> Branches => Set<Branch>();
    public DbSet<Employee> Employees => Set<Employee>();
    public DbSet<WorkOrder> Orders => Set<WorkOrder>();
    public DbSet<Punch> Punches => Set<Punch>();
    public DbSet<StatusLog> StatusLogs => Set<StatusLog>();
    public DbSet<StoredFile> Files => Set<StoredFile>();
    public DbSet<OrderAssistant> OrderAssistants => Set<OrderAssistant>();
    public DbSet<OrderRequest> OrderRequests => Set<OrderRequest>();
    public DbSet<PriceSuggestion> PriceSuggestions => Set<PriceSuggestion>();
    public DbSet<FactoryRecord> FactoryRecords => Set<FactoryRecord>();
    public DbSet<OrderDevice> OrderDevices => Set<OrderDevice>();
    public DbSet<OrderTransfer> OrderTransfers => Set<OrderTransfer>();
    public DbSet<OrderExit> OrderExits => Set<OrderExit>();
    public DbSet<Registration> Registrations => Set<Registration>();
    public DbSet<WorkLog> WorkLogs => Set<WorkLog>();
    public DbSet<OrderCharge> OrderCharges => Set<OrderCharge>();
    public DbSet<InboxItem> Inbox => Set<InboxItem>();
    public DbSet<ReviewReminder> ReviewReminders => Set<ReviewReminder>();
    public DbSet<Customer> Customers => Set<Customer>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        // v2.25 测试数据隔离 + v2.27 分公司隔离：所有读取路径统一过滤（要跨过去时用 IgnoreQueryFilters）。
        // 分公司这一层：员工表不过滤（跨分公司指派时要能显示对方的名字，名单由各服务自己按分公司取）；
        // 工单 = 本分公司的 + ExtraOrderIds 里那几张；工单的子记录跟着工单走；客户只看本分公司的。
        // 过滤条件里只用工单自己的列，不要用导航到别的带过滤的表（会循环）。
        b.Entity<Employee>().HasQueryFilter(x => DemoView == null || x.IsDemo == DemoView);
        // v2.28 测试分公司只有测试账号看得到（没登录的注册页另外在 BranchService.Options 里挡）
        b.Entity<Branch>().HasQueryFilter(x => DemoView == null || x.IsDemo == DemoView);
        // v2.30 已删除的工单（DeletedAt 有值）连同它的打卡、记录等一律看不到
        b.Entity<WorkOrder>().HasQueryFilter(x => x.DeletedAt == null && (DemoView == null || x.IsDemo == DemoView)
            && (BranchScope == null || x.BranchId == BranchScope || ExtraOrderIds.Contains(x.Id)));
        b.Entity<Customer>().HasQueryFilter(x => (DemoView == null || x.IsDemo == DemoView)
            && (BranchScope == null || x.BranchId == BranchScope));
        b.Entity<Registration>().HasQueryFilter(x => DemoView != true
            && (BranchScope == null || x.BranchId == null || x.BranchId == BranchScope));
        b.Entity<Punch>().HasQueryFilter(x => x.Order!.DeletedAt == null && (DemoView == null || x.Order!.IsDemo == DemoView)
            && (BranchScope == null || x.Order!.BranchId == BranchScope || ExtraOrderIds.Contains(x.OrderId)));
        b.Entity<StatusLog>().HasQueryFilter(x => x.Order!.DeletedAt == null && (DemoView == null || x.Order!.IsDemo == DemoView)
            && (BranchScope == null || x.Order!.BranchId == BranchScope || ExtraOrderIds.Contains(x.OrderId)));
        b.Entity<OrderAssistant>().HasQueryFilter(x => x.Order!.DeletedAt == null && (DemoView == null || x.Order!.IsDemo == DemoView)
            && (BranchScope == null || x.Order!.BranchId == BranchScope || ExtraOrderIds.Contains(x.OrderId)));
        b.Entity<WorkLog>().HasQueryFilter(x => x.Order!.DeletedAt == null && (DemoView == null || x.Order!.IsDemo == DemoView)
            && (BranchScope == null || x.Order!.BranchId == BranchScope || ExtraOrderIds.Contains(x.OrderId)));
        b.Entity<OrderRequest>().HasQueryFilter(x => x.Order!.DeletedAt == null && (DemoView == null || x.Order!.IsDemo == DemoView)
            && (BranchScope == null || x.Order!.BranchId == BranchScope || ExtraOrderIds.Contains(x.OrderId)));
        b.Entity<OrderCharge>().HasQueryFilter(x => x.Order!.DeletedAt == null && (DemoView == null || x.Order!.IsDemo == DemoView)
            && (BranchScope == null || x.Order!.BranchId == BranchScope || ExtraOrderIds.Contains(x.OrderId)));
        b.Entity<PriceSuggestion>().HasQueryFilter(x => x.Order!.DeletedAt == null && (DemoView == null || x.Order!.IsDemo == DemoView)
            && (BranchScope == null || x.Order!.BranchId == BranchScope || ExtraOrderIds.Contains(x.OrderId)));
        b.Entity<FactoryRecord>().HasQueryFilter(x => x.Order!.DeletedAt == null && (DemoView == null || x.Order!.IsDemo == DemoView)
            && (BranchScope == null || x.Order!.BranchId == BranchScope || ExtraOrderIds.Contains(x.OrderId)));
        b.Entity<OrderDevice>().HasQueryFilter(x => x.Order!.DeletedAt == null && (DemoView == null || x.Order!.IsDemo == DemoView)
            && (BranchScope == null || x.Order!.BranchId == BranchScope || ExtraOrderIds.Contains(x.OrderId)));
        b.Entity<OrderTransfer>().HasQueryFilter(x => x.Order!.DeletedAt == null && (DemoView == null || x.Order!.IsDemo == DemoView)
            && (BranchScope == null || x.Order!.BranchId == BranchScope || ExtraOrderIds.Contains(x.OrderId)));
        b.Entity<OrderExit>().HasQueryFilter(x => x.Order!.DeletedAt == null && (DemoView == null || x.Order!.IsDemo == DemoView)
            && (BranchScope == null || x.Order!.BranchId == BranchScope || ExtraOrderIds.Contains(x.OrderId)));

        b.Entity<Branch>(e =>
        {
            e.Property(x => x.Name).HasMaxLength(50);
            e.HasIndex(x => x.Name).IsUnique();
        });

        b.Entity<Employee>(e =>
        {
            e.Property(x => x.Name).HasMaxLength(50);
            e.Property(x => x.Phone).HasMaxLength(20);
            e.Property(x => x.Department).HasMaxLength(50);
            e.Property(x => x.OpenId).HasMaxLength(64);
            e.Property(x => x.MutedNotices).HasMaxLength(100);
            e.Property(x => x.PasswordHash).HasMaxLength(256);
            e.Property(x => x.Role).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Position).HasConversion<string>().HasMaxLength(20);
            e.Ignore(x => x.DisplayPosition);
            e.Ignore(x => x.IsSalesManager);
            e.HasIndex(x => x.Phone).IsUnique();
            e.HasIndex(x => x.OpenId);
            e.HasOne(x => x.AvatarFile).WithMany().HasForeignKey(x => x.AvatarFileId).OnDelete(DeleteBehavior.SetNull);
            e.Ignore(x => x.Surname);
            e.HasIndex(x => x.BranchId);
        });

        b.Entity<WorkOrder>(e =>
        {
            e.Property(x => x.CustomerConfirm).HasMaxLength(20);
            e.Property(x => x.TestResult).HasMaxLength(500);
            e.Property(x => x.OpenIssues).HasMaxLength(500);
            e.Property(x => x.Kind).HasConversion<string>().HasMaxLength(20);
            e.HasIndex(x => x.Kind);
            // v2.23 归哪位销售
            e.HasOne(x => x.Sales).WithMany().HasForeignKey(x => x.SalesId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.SalesSharedBy).WithMany().HasForeignKey(x => x.SalesSharedById).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(x => x.SalesId);
            e.HasIndex(x => x.BranchId);
        });
        b.Entity<StoredFile>(e => e.Property(x => x.PhotoStage).HasMaxLength(10));
        b.Entity<OrderRequest>(e => e.Property(x => x.TargetServiceType).HasConversion<string>().HasMaxLength(20));

        b.Entity<Customer>(e =>
        {
            e.Property(x => x.Name).HasMaxLength(100);
            e.Property(x => x.ContactName).HasMaxLength(50);
            e.Property(x => x.ContactPhone).HasMaxLength(24);
            e.Property(x => x.Address).HasMaxLength(300);
            e.Property(x => x.ProjectNo).HasMaxLength(50);
            e.Property(x => x.Note).HasMaxLength(500);
            e.Property(x => x.SatDate).HasMaxLength(10);
            e.HasIndex(x => new { x.OwnerId, x.Name }).IsUnique();
            e.HasIndex(x => x.BranchId);
        });

        b.Entity<InboxItem>(e =>
        {
            e.ToTable("Inbox");
            e.Property(x => x.Title).HasMaxLength(60);
            e.Property(x => x.Content).HasMaxLength(300);
            e.Property(x => x.OrderNo).HasMaxLength(40);
            e.Property(x => x.Customer).HasMaxLength(100);
            e.HasIndex(x => new { x.EmployeeId, x.Id });
        });

        b.Entity<OrderCharge>(e =>
        {
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Amount).HasConversion<double?>();
            e.Property(x => x.Reason).HasMaxLength(200);
            e.Property(x => x.QuoteNote).HasMaxLength(200);
            e.Property(x => x.DirectorNote).HasMaxLength(200);
            e.Property(x => x.SupervisorNote).HasMaxLength(200);
            e.Property(x => x.ReturnNote).HasMaxLength(250);
            e.HasIndex(x => x.OrderId).IsUnique();
            e.HasIndex(x => x.Status);
            e.HasOne(x => x.Order).WithMany().HasForeignKey(x => x.OrderId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Requester).WithMany().HasForeignKey(x => x.RequesterId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Sales).WithMany().HasForeignKey(x => x.SalesId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Director).WithMany().HasForeignKey(x => x.DirectorId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Supervisor).WithMany().HasForeignKey(x => x.SupervisorId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.FreeBy).WithMany().HasForeignKey(x => x.FreeById).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<WorkLog>(e =>
        {
            e.Property(x => x.Content).HasMaxLength(1000);
            e.HasIndex(x => new { x.OrderId, x.EngineerId, x.Date }).IsUnique();
            e.HasOne(x => x.Order).WithMany().HasForeignKey(x => x.OrderId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Engineer).WithMany().HasForeignKey(x => x.EngineerId).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<Registration>(e =>
        {
            e.Property(x => x.Name).HasMaxLength(50);
            e.Property(x => x.Phone).HasMaxLength(20);
            e.Property(x => x.PasswordHash).HasMaxLength(256);
            e.Property(x => x.OpenId).HasMaxLength(64);
            e.Property(x => x.RejectReason).HasMaxLength(200);
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
            e.HasIndex(x => x.Phone).IsUnique();
            e.HasIndex(x => x.Status);
            e.HasOne(x => x.ReviewedBy).WithMany().HasForeignKey(x => x.ReviewedById).OnDelete(DeleteBehavior.SetNull);
        });

        b.Entity<WorkOrder>(e =>
        {
            e.ToTable("WorkOrders");
            e.Property(x => x.OrderNo).HasMaxLength(20);
            e.HasIndex(x => x.OrderNo).IsUnique();
            e.HasIndex(x => x.Status);
            e.HasIndex(x => x.CreatedAt);
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Source).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.ProblemType).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Urgency).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.ServiceType).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.RunStatus).HasConversion<string>().HasMaxLength(20);
            // SQLite 不支持 decimal 排序/聚合，用 double 存储
            e.Property(x => x.Price).HasConversion<double>();
            // PriceSet：不要 HasDefaultValue(true)（EF 会吞掉显式的 false）；列默认值只写在迁移里
            e.Property(x => x.HoldReasonType).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.HoldFromStatus).HasConversion<string>().HasMaxLength(20);
            // v1.3：DeviceText / PendingTransferToId 都不要 HasDefaultValue；PendingTransferToId 是普通整数列（无外键）
            e.Property(x => x.DeviceText).HasMaxLength(250);
            e.HasIndex(x => x.PendingTransferToId);
            e.HasOne(x => x.Creator).WithMany().HasForeignKey(x => x.CreatorId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Assignee).WithMany().HasForeignKey(x => x.AssigneeId).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<Punch>(e =>
        {
            e.Property(x => x.Kind).HasConversion<string>().HasMaxLength(10);
            e.HasIndex(x => new { x.EngineerId, x.Time });
            e.HasOne(x => x.Order).WithMany(o => o.Punches).HasForeignKey(x => x.OrderId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Engineer).WithMany().HasForeignKey(x => x.EngineerId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.SupplementBy).WithMany().HasForeignKey(x => x.SupplementById).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.PhotoFile).WithMany().HasForeignKey(x => x.PhotoFileId).OnDelete(DeleteBehavior.SetNull);
        });

        b.Entity<StatusLog>(e =>
        {
            e.Property(x => x.ToStatus).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Kind).HasConversion<string>().HasMaxLength(20);
            e.HasOne(x => x.Order).WithMany(o => o.Logs).HasForeignKey(x => x.OrderId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Actor).WithMany().HasForeignKey(x => x.ActorId).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<StoredFile>(e =>
        {
            e.ToTable("StoredFiles");
            e.Property(x => x.Category).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Path).HasMaxLength(260);
            e.Property(x => x.MimeType).HasMaxLength(100);
            e.Property(x => x.DisplayName).HasMaxLength(200);
            // v1.3：不要 HasDefaultValue（EF 会吞掉与 CLR 默认值相同的显式值）；列默认值 'Other' 只写在迁移里
            e.Property(x => x.AttachmentType).HasConversion<string>().HasMaxLength(20);
            e.HasIndex(x => x.OrderId);
            e.HasIndex(x => x.CreatedAt);
            // v1.2 软删除：已删除的文件对所有读取路径都视为不存在（需要看到时用 IgnoreQueryFilters）
            e.HasQueryFilter(x => x.DeletedAt == null);
        });

        b.Entity<OrderAssistant>(e =>
        {
            e.HasIndex(x => new { x.OrderId, x.EngineerId }).IsUnique();
            e.HasIndex(x => x.EngineerId);
            e.HasOne(x => x.Order).WithMany(o => o.Assistants).HasForeignKey(x => x.OrderId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Engineer).WithMany().HasForeignKey(x => x.EngineerId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.AddedBy).WithMany().HasForeignKey(x => x.AddedById).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<OrderRequest>(e =>
        {
            e.Property(x => x.Type).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.HoldReasonType).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Note).HasMaxLength(200);
            e.Property(x => x.Reply).HasMaxLength(200);
            e.HasIndex(x => x.OrderId);
            e.HasIndex(x => x.Status);
            e.HasOne(x => x.Order).WithMany().HasForeignKey(x => x.OrderId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Requester).WithMany().HasForeignKey(x => x.RequesterId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.TargetEngineer).WithMany().HasForeignKey(x => x.TargetEngineerId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Decider).WithMany().HasForeignKey(x => x.DeciderId).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<PriceSuggestion>(e =>
        {
            e.Property(x => x.Amount).HasConversion<double>();
            e.Property(x => x.Note).HasMaxLength(200);
            e.HasIndex(x => x.OrderId);
            e.HasOne(x => x.Order).WithMany().HasForeignKey(x => x.OrderId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Sales).WithMany().HasForeignKey(x => x.SalesId).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<FactoryRecord>(e =>
        {
            e.Property(x => x.Node).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Courier).HasMaxLength(50);
            e.Property(x => x.TrackingNo).HasMaxLength(50);
            e.Property(x => x.Note).HasMaxLength(500);
            e.HasIndex(x => new { x.OrderId, x.Node }).IsUnique();
            e.HasOne(x => x.Order).WithMany().HasForeignKey(x => x.OrderId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Operator).WithMany().HasForeignKey(x => x.OperatorId).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<ReviewReminder>(e =>
        {
            e.Property(x => x.Scope).HasMaxLength(20);
            e.Property(x => x.Key).HasMaxLength(60);
            e.HasIndex(x => new { x.Scope, x.Key }).IsUnique();
        });

        // ---------- v1.3 ----------

        b.Entity<OrderDevice>(e =>
        {
            e.Property(x => x.Name).HasMaxLength(100);
            e.Property(x => x.Sn).HasMaxLength(100);
            e.Property(x => x.Model).HasMaxLength(100);
            e.HasIndex(x => x.OrderId);
            e.HasOne(x => x.Order).WithMany(o => o.Devices).HasForeignKey(x => x.OrderId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<OrderTransfer>(e =>
        {
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Reason).HasMaxLength(200);
            e.Property(x => x.Reply).HasMaxLength(200);
            e.HasIndex(x => x.OrderId);
            e.HasIndex(x => new { x.ToEngineerId, x.Status });
            e.HasOne(x => x.Order).WithMany().HasForeignKey(x => x.OrderId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.From).WithMany().HasForeignKey(x => x.FromEngineerId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.To).WithMany().HasForeignKey(x => x.ToEngineerId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.DecidedBy).WithMany().HasForeignKey(x => x.DecidedById).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<OrderExit>(e =>
        {
            e.Property(x => x.Via).HasConversion<string>().HasMaxLength(20);
            e.HasIndex(x => new { x.OrderId, x.EngineerId }).IsUnique();
            e.HasIndex(x => x.EngineerId);
            e.HasOne(x => x.Order).WithMany(o => o.Exits).HasForeignKey(x => x.OrderId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Engineer).WithMany().HasForeignKey(x => x.EngineerId).OnDelete(DeleteBehavior.Restrict);
        });
    }
}
