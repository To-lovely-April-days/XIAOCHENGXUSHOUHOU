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
        }
    }

    public override int SaveChanges(bool acceptAllChangesOnSuccess)
    {
        StampDemo();
        return base.SaveChanges(acceptAllChangesOnSuccess);
    }

    public override Task<int> SaveChangesAsync(bool acceptAllChangesOnSuccess, CancellationToken cancellationToken = default)
    {
        StampDemo();
        return base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
    }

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
    public DbSet<Customer> Customers => Set<Customer>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        // v2.25 测试数据隔离：所有读取路径统一过滤（要跨过去时用 IgnoreQueryFilters）
        b.Entity<Employee>().HasQueryFilter(x => DemoView == null || x.IsDemo == DemoView);
        b.Entity<WorkOrder>().HasQueryFilter(x => DemoView == null || x.IsDemo == DemoView);
        b.Entity<Customer>().HasQueryFilter(x => DemoView == null || x.IsDemo == DemoView);
        b.Entity<Registration>().HasQueryFilter(x => DemoView != true);
        b.Entity<Punch>().HasQueryFilter(x => DemoView == null || x.Order!.IsDemo == DemoView);
        b.Entity<StatusLog>().HasQueryFilter(x => DemoView == null || x.Order!.IsDemo == DemoView);
        b.Entity<OrderAssistant>().HasQueryFilter(x => DemoView == null || x.Order!.IsDemo == DemoView);
        b.Entity<WorkLog>().HasQueryFilter(x => DemoView == null || x.Order!.IsDemo == DemoView);
        b.Entity<OrderRequest>().HasQueryFilter(x => DemoView == null || x.Order!.IsDemo == DemoView);
        b.Entity<OrderCharge>().HasQueryFilter(x => DemoView == null || x.Order!.IsDemo == DemoView);
        b.Entity<PriceSuggestion>().HasQueryFilter(x => DemoView == null || x.Order!.IsDemo == DemoView);
        b.Entity<FactoryRecord>().HasQueryFilter(x => DemoView == null || x.Order!.IsDemo == DemoView);
        b.Entity<OrderDevice>().HasQueryFilter(x => DemoView == null || x.Order!.IsDemo == DemoView);
        b.Entity<OrderTransfer>().HasQueryFilter(x => DemoView == null || x.Order!.IsDemo == DemoView);
        b.Entity<OrderExit>().HasQueryFilter(x => DemoView == null || x.Order!.IsDemo == DemoView);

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
