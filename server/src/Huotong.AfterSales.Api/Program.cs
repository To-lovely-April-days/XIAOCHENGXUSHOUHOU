using System.Text.RegularExpressions;
using Huotong.AfterSales.Api.Data;
using Huotong.AfterSales.Api.Domain;
using Huotong.AfterSales.Api.Infrastructure;
using Huotong.AfterSales.Api.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;

var builder = WebApplication.CreateBuilder(args);
var config = builder.Configuration;

// ---------- 配置 ----------
builder.Services.Configure<JwtOptions>(config.GetSection("Jwt"));
builder.Services.Configure<WeChatOptions>(config.GetSection("WeChat"));
builder.Services.Configure<DingTalkOptions>(config.GetSection("DingTalk"));
builder.Services.Configure<AppSettings>(config);
var jwt = config.GetSection("Jwt").Get<JwtOptions>() ?? new JwtOptions();
if (string.IsNullOrWhiteSpace(jwt.Key) || jwt.Key.Length < 32)
    throw new InvalidOperationException("Jwt:Key 未配置或长度不足 32 位");
if (!builder.Environment.IsDevelopment() && jwt.Key.StartsWith("CHANGE-ME"))
    throw new InvalidOperationException("正式环境必须设置自己的 Jwt:Key（环境变量 Jwt__Key，≥32 位随机字符串）");
var wxOpt = config.GetSection("WeChat").Get<WeChatOptions>() ?? new WeChatOptions();
if (!wxOpt.MockMode && (string.IsNullOrWhiteSpace(wxOpt.AppId) || string.IsNullOrWhiteSpace(wxOpt.AppSecret)))
    Console.Error.WriteLine("警告：WeChat:AppId / WeChat:AppSecret 未配置，小程序微信登录与手机号验证将失败。" +
        "本地开发：dotnet user-secrets set \"WeChat:AppSecret\" \"<密钥>\"；服务器：环境变量 WeChat__AppSecret。");
// v1.4 订阅消息：配置写错只提示、不阻止启动（写错的字段会填占位符，微信可能拒收整条消息）
foreach (var problem in SubscribeService.ConfigProblems(wxOpt.Subscribe))
    Console.Error.WriteLine("警告：WeChat:Subscribe 配置有误：" + problem);

// ---------- 数据库 ----------
var provider = config["Database:Provider"] ?? "Sqlite";
var connStr = config.GetConnectionString("Default") ?? "Data Source=data/aftersales.db";
var isSqlite = !provider.Equals("SqlServer", StringComparison.OrdinalIgnoreCase);
if (isSqlite)
{
    // 相对路径按 ContentRoot 解析，并自动建目录
    var csb = new Microsoft.Data.Sqlite.SqliteConnectionStringBuilder(connStr);
    if (!Path.IsPathRooted(csb.DataSource) && csb.DataSource != ":memory:")
        csb.DataSource = Path.Combine(builder.Environment.ContentRootPath, csb.DataSource);
    var dbDir = Path.GetDirectoryName(csb.DataSource);
    if (!string.IsNullOrEmpty(dbDir)) Directory.CreateDirectory(dbDir);
    connStr = csb.ToString();
}
builder.Services.AddDbContext<AppDbContext>(o =>
{
    if (isSqlite) o.UseSqlite(connStr);
    else o.UseSqlServer(connStr);
    // v1.3：工单查询同时 Include 协助人与退出记录两个小集合（协助人 ≤ 5、退出记录通常 0–2 条），按契约保持单条查询、不拆分；
    // 关掉 EF 对「多个集合 Include」的提示，避免每种查询都在日志里记一条警告
    o.ConfigureWarnings(w => w.Ignore(Microsoft.EntityFrameworkCore.Diagnostics.RelationalEventId.MultipleCollectionIncludeWarning));
});

// ---------- 服务 ----------
builder.Services.AddSingleton<IClock, BeijingClock>();
builder.Services.AddHttpContextAccessor();
builder.Services.AddMemoryCache();
builder.Services.AddOutboundHttpClients();
builder.Services.AddSingleton<IWeChatService, WeChatService>();
builder.Services.AddSingleton<INotifier, DingTalkRobotNotifier>();
builder.Services.AddSingleton<ISubscribeNotifier, SubscribeService>();
builder.Services.AddSingleton<TokenService>();
builder.Services.AddScoped<FileService>();
builder.Services.AddScoped<OrderViewBuilder>();
builder.Services.AddScoped<AuthService>();
builder.Services.AddScoped<OrderService>();
builder.Services.AddScoped<PunchService>();
builder.Services.AddScoped<HoursService>();
builder.Services.AddScoped<HomeService>();
builder.Services.AddScoped<AdminService>();
builder.Services.AddScoped<AdminReportService>();
builder.Services.AddScoped<AssistantService>();
builder.Services.AddScoped<HandoverService>();
builder.Services.AddScoped<FileCenterService>();
builder.Services.AddScoped<PasswordService>();
builder.Services.AddSingleton<LoginThrottle>();
builder.Services.AddSingleton<RegisterThrottle>();
builder.Services.AddScoped<AccountService>();
builder.Services.AddHostedService<ReviewReminderWorker>(); // v2.31 3 天没处理再提醒
builder.Services.AddScoped<CustomerService>();
builder.Services.AddScoped<StatsService>();
builder.Services.AddScoped<BranchService>();

builder.Services.AddControllers()
    .AddJsonOptions(o => JsonSetup.Configure(o.JsonSerializerOptions))
    .ConfigureApiBehaviorOptions(o =>
    {
        // 模型校验失败 → 40000 + 第一条中文错误
        o.InvalidModelStateResponseFactory = ctx =>
        {
            var first = ctx.ModelState.Where(kv => kv.Value?.Errors.Count > 0)
                .Select(kv => (Key: kv.Key, Msg: kv.Value!.Errors[0].ErrorMessage)).FirstOrDefault();
            var msg = first.Msg;
            if (string.IsNullOrEmpty(msg) || !Regex.IsMatch(msg, @"[一-龥]"))
            {
                var field = (first.Key ?? "").TrimStart('$', '.');
                msg = string.IsNullOrEmpty(field) ? "请求参数格式错误" : $"参数 {field} 格式不正确";
            }
            return new BadRequestObjectResult(ApiResponse.Fail(40000, msg));
        };
    });
builder.Services.ConfigureHttpJsonOptions(o => JsonSetup.Configure(o.SerializerOptions));
builder.Services.Configure<Microsoft.AspNetCore.Mvc.MvcOptions>(o => o.SuppressImplicitRequiredAttributeForNonNullableReferenceTypes = true);

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(o =>
{
    o.MapInboundClaims = false;
    o.TokenValidationParameters = new TokenValidationParameters
    {
        ValidIssuer = jwt.Issuer,
        ValidAudience = "huotong-app",
        IssuerSigningKey = TokenService.SigningKey(jwt.Key),
        NameClaimType = ClaimsExtensions.UserIdClaim,
        RoleClaimType = ClaimsExtensions.RoleClaim,
        ClockSkew = TimeSpan.FromMinutes(1)
    };
    o.Events = new JwtBearerEvents
    {
        OnChallenge = async ctx =>
        {
            ctx.HandleResponse();
            await ExceptionMiddleware.Write(ctx.HttpContext, 401, 40100, "登录已失效，请重新登录");
        },
        OnForbidden = ctx => ExceptionMiddleware.Write(ctx.HttpContext, 403, 40300, "无权限"),
        // 每次请求复核账号：不存在 / 已停用 / 角色已变 / 令牌版本已变（解绑等）→ 认证失败 → OnChallenge 返回 40100
        OnTokenValidated = async ctx =>
        {
            var p = ctx.Principal;
            var idText = p?.FindFirst(ClaimsExtensions.UserIdClaim)?.Value;
            var roleText = p?.FindFirst(ClaimsExtensions.RoleClaim)?.Value;
            var tvText = p?.FindFirst(ClaimsExtensions.TokenVersionClaim)?.Value ?? "0";
            if (!int.TryParse(idText, out var uid)) { ctx.Fail("account invalid"); return; }
            var db = ctx.HttpContext.RequestServices.GetRequiredService<AppDbContext>();
            var emp = await db.Employees.AsNoTracking().Where(e => e.Id == uid)
                .Select(e => new { e.Enabled, e.Role, e.TokenVersion, e.IsAdmin, e.Position, e.CanApprove, e.IsDemo, e.BranchId }).FirstOrDefaultAsync();
            if (emp == null || !emp.Enabled || emp.Role.ToString() != roleText || emp.TokenVersion.ToString() != tvText)
            {
                ctx.Fail("account invalid");
                return;
            }
            // v2.25 这次请求后面所有的查询：测试账号只看测试数据，正式账号看不到测试数据
            db.DemoView = emp.IsDemo;
            // v2.27 分公司：有分公司的人只看本分公司的（外加别的分公司里他参与的那几张）；总部的人不限
            await db.ApplyBranchScope(uid, emp.Role, emp.BranchId);
            // v1.7：管理员权限 / 销售主管以数据库为准（升级前签发的旧令牌里没有这两个声明，也不必重新登录）
            if (p?.Identity is System.Security.Claims.ClaimsIdentity identity)
            {
                foreach (var c in identity.FindAll(x => x.Type is ClaimsExtensions.AdminClaim or ClaimsExtensions.SalesManagerClaim or ClaimsExtensions.ApproverClaim or ClaimsExtensions.BranchClaim).ToList())
                    identity.RemoveClaim(c);
                if (emp.BranchId != null)
                    identity.AddClaim(new System.Security.Claims.Claim(ClaimsExtensions.BranchClaim, emp.BranchId.Value.ToString()));
                var salesManager = emp.Role == Role.Sales && emp.Position == Position.SalesManager;
                identity.AddClaim(new System.Security.Claims.Claim(ClaimsExtensions.SalesManagerClaim, salesManager ? "1" : "0"));
                // v2.21 总经理助理 + 电脑后台登录的令牌：这次请求按「有管理员权限的售后主管」对待，电脑后台的全部功能都能用。
                // 小程序登录的令牌没有这个标记，还是助理（只管人和工时，AssistantGuard 照常拦工单）。
                var console = emp.Role == Role.Assistant && identity.HasClaim(ClaimsExtensions.ConsoleClaim, "1");
                if (console)
                {
                    foreach (var c in identity.FindAll(ClaimsExtensions.RoleClaim).ToList()) identity.RemoveClaim(c);
                    identity.AddClaim(new System.Security.Claims.Claim(ClaimsExtensions.RoleClaim, nameof(Role.Supervisor)));
                }
                identity.AddClaim(new System.Security.Claims.Claim(ClaimsExtensions.AdminClaim, emp.IsAdmin || console ? "1" : "0"));
                identity.AddClaim(new System.Security.Claims.Claim(ClaimsExtensions.ApproverClaim, emp.IsAdmin || emp.CanApprove || console ? "1" : "0"));
            }
        }
    };
});
builder.Services.AddAuthorization(o =>
{
    o.AddPolicy(ClaimsExtensions.AdminPolicy, p => p.RequireClaim(ClaimsExtensions.AdminClaim, "1"));
    o.AddPolicy(ClaimsExtensions.ApproverPolicy, p => p.RequireClaim(ClaimsExtensions.ApproverClaim, "1"));
});

builder.Services.AddCors(o => o.AddDefaultPolicy(p =>
{
    var origins = config.GetSection("Cors:Origins").Get<string[]>() ?? Array.Empty<string>();
    if (origins.Length == 0) p.AllowAnyOrigin(); else p.WithOrigins(origins);
    p.AllowAnyHeader().AllowAnyMethod().WithExposedHeaders("Content-Disposition");
}));

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo { Title = "霍桐售后工单 API", Version = "v1" });
    c.MapType<DateTime>(() => new OpenApiSchema { Type = "string", Example = new Microsoft.OpenApi.Any.OpenApiString("2026-11-06T10:05:00") });
    c.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Type = SecuritySchemeType.Http, Scheme = "bearer", BearerFormat = "JWT", In = ParameterLocation.Header, Name = "Authorization"
    });
    c.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        { new OpenApiSecurityScheme { Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" } }, Array.Empty<string>() }
    });
    c.CustomSchemaIds(t => t.FullName);
});

var app = builder.Build();

// ---------- 初始化数据库 ----------
var uploadRoot = Path.Combine(app.Environment.ContentRootPath, "uploads");
Directory.CreateDirectory(uploadRoot);
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    if (db.Database.IsSqlite())
    {
        db.Database.Migrate();
    }
    else
    {
        // 迁移基于 SQLite 生成，SQL Server 直接按模型建表
        db.Database.EnsureCreated();
    }
    if (config.GetValue<bool>("Seed:Enabled"))
    {
        var clock = scope.ServiceProvider.GetRequiredService<IClock>();
        await SeedData.RunAsync(db, uploadRoot, clock.Now, config["Seed:SupervisorPassword"]);
    }
    var startupLog = scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("Startup");
    // 正式环境首次启动：没有任何主管时，按 Bootstrap:SupervisorName/SupervisorPhone 建第一个主管
    var first = await PasswordService.BootstrapFirstSupervisor(db, config["Bootstrap:SupervisorName"],
        config["Bootstrap:SupervisorPhone"], config["Bootstrap:SupervisorPassword"],
        scope.ServiceProvider.GetRequiredService<IClock>().Now);
    if (first.Error != null) startupLog.LogWarning("初始主管未创建：{Error}", first.Error);
    else if (first.Created) startupLog.LogInformation("已创建初始主管 {Name}", config["Bootstrap:SupervisorName"]);
    // 已有数据库首次开通 PC 后台：给未设密码的主管设上 Bootstrap:SupervisorPassword
    var bootstrap = await PasswordService.BootstrapSupervisors(db, config["Bootstrap:SupervisorPassword"]);
    if (bootstrap.Error != null)
        startupLog.LogWarning("Bootstrap:SupervisorPassword 未生效：{Error}", bootstrap.Error);
    else if (bootstrap.Count > 0)
        startupLog.LogInformation("已按 Bootstrap:SupervisorPassword 为 {Count} 个未设密码的主管设置初始密码", bootstrap.Count);
}

// v2.19 测试工单：只在命令行带参数时执行，做完就退出，不启动网站
if (args.Contains("--demo-seed") || args.Contains("--demo-purge"))
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    try
    {
        var msg = args.Contains("--demo-purge")
            ? await DemoData.PurgeAsync(db, uploadRoot)
            : await DemoData.SeedAsync(db, uploadRoot, scope.ServiceProvider.GetRequiredService<IClock>().Now);
        Console.WriteLine(msg);
    }
    catch (InvalidOperationException ex)
    {
        Console.WriteLine("没有执行：" + ex.Message);
        Environment.ExitCode = 1;
    }
    return;
}

app.UseMiddleware<ExceptionMiddleware>();
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}
app.UseCors();
// 受限 / 已删除的「文档」不再能通过静态地址取到（文档一律走 /api/files/{id}/download）；图片、视频不受影响
app.Use(async (ctx, next) =>
{
    if (ctx.Request.Path.StartsWithSegments("/uploads", out var rest) && rest.HasValue
        && await ctx.RequestServices.GetRequiredService<FileService>().StaticBlocked(rest.Value))
    {
        ctx.Response.StatusCode = StatusCodes.Status404NotFound;
        return;
    }
    await next();
});
// 默认的扩展名表不认识 .heic / .heif（静态文件中间件对未知类型直接 404）：补上所有允许落盘的扩展名
var uploadTypes = new Microsoft.AspNetCore.StaticFiles.FileExtensionContentTypeProvider();
foreach (var (ext, mime) in FileService.StoredTypes) uploadTypes.Mappings[ext] = mime;
app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = new PhysicalFileProvider(uploadRoot),
    RequestPath = "/uploads",
    ContentTypeProvider = uploadTypes,
    OnPrepareResponse = c =>
    {
        // 上传文件按存储的类型原样输出，禁止浏览器猜测类型（v1.2）
        var h = c.Context.Response.Headers;
        h["X-Content-Type-Options"] = "nosniff";
        // 只有位图图片和视频允许在浏览器里直接展示；其余（文档，以及 v1.1 时代按客户端声明类型存下来的 .html / .svg 等）
        // 一律作为下载输出，不在本站源下渲染
        var ct = c.Context.Response.ContentType ?? "";
        var inline = (ct.StartsWith("image/", StringComparison.OrdinalIgnoreCase) && !ct.StartsWith("image/svg", StringComparison.OrdinalIgnoreCase))
                     || ct.StartsWith("video/", StringComparison.OrdinalIgnoreCase);
        if (!inline) h.ContentDisposition = "attachment";
    }
});

// PC 主管后台静态页面：wwwroot/admin/ → /admin/（匿名访问，位于认证中间件之前；页面内的 /api 调用自带 token）
var adminRoot = Path.Combine(app.Environment.WebRootPath ?? Path.Combine(app.Environment.ContentRootPath, "wwwroot"), "admin");
Directory.CreateDirectory(adminRoot);
var adminFiles = new PhysicalFileProvider(adminRoot);
app.Use(async (ctx, next) =>
{
    // /admin → /admin/（保留查询串），保证页面里的相对路径正确
    if (ctx.Request.Path.Value == "/admin" && (HttpMethods.IsGet(ctx.Request.Method) || HttpMethods.IsHead(ctx.Request.Method)))
    {
        ctx.Response.Redirect("/admin/" + ctx.Request.QueryString);
        return;
    }
    await next();
});
app.UseDefaultFiles(new DefaultFilesOptions { FileProvider = adminFiles, RequestPath = "/admin" });
app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = adminFiles,
    RequestPath = "/admin",
    OnPrepareResponse = c =>
    {
        // 页面入口与脚本/样式每次向服务器校验（ETag，未变化返回 304），发布新版本后立即生效。
        // 后台是无构建的 ES 模块：若浏览器把新旧模块混用（旧 enums.js + 新视图），整页会白屏，所以 js/css 也不能走启发式缓存。
        var name = c.File.Name;
        if (name.EndsWith(".html", StringComparison.OrdinalIgnoreCase)
            || name.EndsWith(".js", StringComparison.OrdinalIgnoreCase)
            || name.EndsWith(".css", StringComparison.OrdinalIgnoreCase))
            c.Context.Response.Headers.CacheControl = "no-cache";
    }
});
app.UseAuthentication();
// v2.18 总经理账号只看不操作（规则见 BossGuard）
app.Use(async (ctx, next) =>
{
    if (ctx.User.Identity?.IsAuthenticated == true
        && BossGuard.Blocks(ctx.User.FindFirst(ClaimsExtensions.RoleClaim)?.Value, ctx.Request.Method, ctx.Request.Path.Value))
    {
        await ExceptionMiddleware.Write(ctx, 403, 40300, BossGuard.Message);
        return;
    }
    // v2.20 总经理助理只管人和工时（规则见 AssistantGuard）
    if (ctx.User.Identity?.IsAuthenticated == true
        && AssistantGuard.Blocks(ctx.User.FindFirst(ClaimsExtensions.RoleClaim)?.Value, ctx.Request.Path.Value))
    {
        await ExceptionMiddleware.Write(ctx, 403, 40300, AssistantGuard.Message);
        return;
    }
    await next();
});
app.UseAuthorization();
app.MapControllers();
app.MapGet("/", () => Results.Ok(ApiResponse.Ok(new { name = "霍桐售后工单 API", status = "ok" }))).ExcludeFromDescription();

// 未匹配的 /api 路由也返回包装体
app.MapFallback("/api/{**path}", (HttpContext ctx) => ExceptionMiddleware.Write(ctx, 404, 40400, "接口不存在"));

app.Run();

public partial class Program { }
