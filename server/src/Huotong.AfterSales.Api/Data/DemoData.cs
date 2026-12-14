using System.IO.Compression;
using Huotong.AfterSales.Api.Domain;
using Huotong.AfterSales.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace Huotong.AfterSales.Api.Data;

/// <summary>
/// v2.19 测试工单：给「张辉-角色」这几个测试账号生成一批各种状态的工单，用来检查界面。
/// 只通过命令行触发（--demo-seed / --demo-purge），平时启动不会执行。
/// 所有测试工单的客户名以「测试-」开头、工单号以「CS-」开头（不占用正式的 SH- 流水号）；清理时两样都对上才删。
/// </summary>
public static class DemoData
{
    public const string CustomerPrefix = "测试-";
    public const string NoPrefix = "CS-";
    private const string Engineer = "19900000001", Sales = "19900000002", Director = "19900000003", Supervisor = "19900000004";
    // v2.28 分公司：补齐的测试账号
    public const string SupervisorA = "19900000006", SupervisorB = "19900000007", DirectorB = "19900000008", SalesB = "19900000009", EngineerB = "19900000010";
    public const string BranchA = "测试一分公司", BranchB = "测试二分公司";

    /// <summary>320×240 浅灰色占位图（现场照片的位置用）</summary>
    private static readonly byte[] Png = MakePng(320, 240, 0xD5, 0xD9, 0xE2);

    private static byte[] MakePng(int w, int h, byte r, byte g, byte b)
    {
        var raw = new byte[h * (1 + w * 3)];
        for (var y = 0; y < h; y++)
        {
            var o = y * (1 + w * 3);
            for (var x = 0; x < w; x++) { raw[o + 1 + x * 3] = r; raw[o + 2 + x * 3] = g; raw[o + 3 + x * 3] = b; }
        }
        using var z = new MemoryStream();
        using (var d = new ZLibStream(z, CompressionLevel.Optimal, true)) d.Write(raw);
        using var ms = new MemoryStream();
        ms.Write(new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A });
        void Chunk(string type, byte[] data)
        {
            var t = System.Text.Encoding.ASCII.GetBytes(type);
            ms.Write(BE((uint)data.Length)); ms.Write(t); ms.Write(data);
            ms.Write(BE(Crc(t.Concat(data).ToArray())));
        }
        var ihdr = new byte[13];
        BE((uint)w).CopyTo(ihdr, 0); BE((uint)h).CopyTo(ihdr, 4);
        ihdr[8] = 8; ihdr[9] = 2;
        Chunk("IHDR", ihdr); Chunk("IDAT", z.ToArray()); Chunk("IEND", Array.Empty<byte>());
        return ms.ToArray();
    }

    private static byte[] BE(uint v) => new[] { (byte)(v >> 24), (byte)(v >> 16), (byte)(v >> 8), (byte)v };

    private static uint Crc(byte[] data)
    {
        var c = 0xFFFFFFFFu;
        foreach (var x in data)
        {
            c ^= x;
            for (var k = 0; k < 8; k++) c = (c & 1) != 0 ? 0xEDB88320u ^ (c >> 1) : c >> 1;
        }
        return c ^ 0xFFFFFFFFu;
    }


    /// <summary>删掉所有测试工单（连同打卡、记录、照片文件、相关通知和测试客户）；账号不动</summary>
    public static async Task<string> PurgeAsync(AppDbContext db, string uploadRoot)
    {
        // v2.25 按测试标记清（测试账号自己建的单也算）
        var orders = await db.Orders.IgnoreQueryFilters().Where(o => o.IsDemo).ToListAsync();
        var ids = orders.Select(o => o.Id).ToList();
        var files = await db.Files.IgnoreQueryFilters().Where(f => f.OrderId != null && ids.Contains(f.OrderId.Value)).ToListAsync();
        var inbox = await db.Inbox.Where(i => ids.Contains(i.OrderId)).ToListAsync();
        var customers = await db.Customers.IgnoreQueryFilters().Where(c => c.IsDemo || c.Name.StartsWith(CustomerPrefix)).ToListAsync();
        await using var tx = await db.Database.BeginTransactionAsync();
        db.Inbox.RemoveRange(inbox);
        db.Customers.RemoveRange(customers);
        // 打卡照片的外键是「置空」，先删工单（子表跟着删），再删文件行
        db.Orders.RemoveRange(orders);
        await db.SaveChangesAsync();
        db.Files.RemoveRange(files);
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        foreach (var f in files)
        {
            var full = Path.Combine(uploadRoot, f.Path.Replace('/', Path.DirectorySeparatorChar));
            if (File.Exists(full)) File.Delete(full);
        }
        return $"已清理测试工单 {orders.Count} 张、照片 {files.Count} 个、测试客户 {customers.Count} 家、通知 {inbox.Count} 条";
    }

    public static async Task<string> SeedAsync(AppDbContext db, string uploadRoot, DateTime now)
    {
        if (await db.Orders.AnyAsync(o => o.OrderNo.StartsWith(NoPrefix))) return "已经有测试工单了。要重新生成请先运行 --demo-purge";
        async Task<Employee> Who(string phone, string what) =>
            await db.Employees.FirstOrDefaultAsync(e => e.Phone == phone && e.Enabled) ?? throw new InvalidOperationException($"找不到测试账号（{what} {phone}）");
        var eng = await Who(Engineer, "工程师");
        var sal = await Who(Sales, "销售");
        var dir = await Who(Director, "销售主管");
        var sup = await Who(Supervisor, "售后主管");
        // v2.25 这四个账号标成测试账号：只看得到测试数据，正式账号也看不到他们
        foreach (var e in new[] { eng, sal, dir, sup }) e.IsDemo = true;
        foreach (var e in await db.Employees.Where(x => x.Phone == "19900000005").ToListAsync()) e.IsDemo = true; // 张辉-总经理（有的话）

        // v2.28 分公司：两个测试分公司（只有测试账号看得到），测试账号按「总部 + 两个分公司」配齐。
        // 原来的工程师 / 销售 / 销售主管进一分公司；带管理员权限的售后主管留在总部；缺的账号自动建（不设密码，到后台「设置密码」后才能登录）。
        async Task<Branch> Br(string name)
        {
            var b = await db.Branches.IgnoreQueryFilters().FirstOrDefaultAsync(x => x.IsDemo && x.Name == name);
            if (b == null) db.Branches.Add(b = new Branch { Name = name, IsDemo = true, Enabled = true, CreatedAt = now });
            b.Enabled = true;
            return b;
        }
        var brA = await Br(BranchA);
        var brB = await Br(BranchB);
        await db.SaveChangesAsync();
        foreach (var e in new[] { eng, sal, dir }) e.BranchId = brA.Id;
        sup.BranchId = sup.IsAdmin ? null : brA.Id;
        var prefix = eng.Name.Contains('-') ? eng.Name[..eng.Name.IndexOf('-')] : "测试";
        var added = new List<string>();
        async Task<Employee> Acc(string phone, string title, Position pos, string dept, Branch br)
        {
            var e = await db.Employees.IgnoreQueryFilters().FirstOrDefaultAsync(x => x.Phone == phone);
            if (e != null && !e.IsDemo) throw new InvalidOperationException($"手机号 {phone} 已经被正式账号占用，没法建测试账号");
            if (e == null)
            {
                e = new Employee
                {
                    Name = $"{prefix}-{title}", Phone = phone, Position = pos, Role = Positions.ToRole(pos), Department = dept,
                    Enabled = true, IsDemo = true, CreatedAt = now
                };
                db.Employees.Add(e);
                added.Add($"{e.Name}（{phone}）");
            }
            e.Enabled = true;
            e.BranchId = br.Id;
            return e;
        }
        var supA = await Acc(SupervisorA, "一分售后主管", Position.Supervisor, "售后部门", brA);
        var supB = await Acc(SupervisorB, "二分售后主管", Position.Supervisor, "售后部门", brB);
        var dirB = await Acc(DirectorB, "二分销售主管", Position.SalesManager, "销售部门", brB);
        var salB = await Acc(SalesB, "二分销售", Position.Sales, "销售部门", brB);
        var engB = await Acc(EngineerB, "二分工程师", Position.Engineer, "售后部门", brB);
        await db.SaveChangesAsync();

        var today = now.Date;
        DateTime T(int daysAgo, int h, int m = 0) => today.AddDays(-daysAgo).AddHours(h).AddMinutes(m);
        var seq = 0;
        var created = new List<WorkOrder>();

        WorkOrder New(string name, OrderStatus status, Employee creator, DateTime at, ServiceType service = ServiceType.Onsite,
            Urgency urgency = Urgency.Normal, string device = "高压反应釜", string model = "HTR-250", string symptom = "升温到 180℃ 左右就不再加热，面板报 E03",
            string address = "江苏省苏州市工业园区星湖街 218 号", double lat = 31.2990, double lng = 120.7361, OrderKind kind = OrderKind.Repair)
        {
            seq++;
            var (city, region) = AddressParser.Parse(address);
            var o = new WorkOrder
            {
                OrderNo = $"{NoPrefix}{at:yyyyMMdd}-{seq:00}", IsDemo = true, Status = status, Kind = kind,
                Source = creator.Role == Role.Sales ? OrderSource.SalesReferral : OrderSource.CustomerDirect,
                ProblemType = ProblemType.Fault, Urgency = urgency, ServiceType = service,
                CustomerName = CustomerPrefix + name, ContactName = "张工", ContactPhone = "13800001234",
                Address = address, City = city, Region = region, Latitude = lat, Longitude = lng,
                DeviceModel = model, DeviceSn = $"HT24{seq:00}-00{seq:00}", SatDate = "2025-01-20", SatSigned = true, ProjectNo = $"HT-2026-1{seq:00}",
                DeviceText = $"{device} {model}",
                FaultTime = kind == OrderKind.Install ? "" : $"{at.Month}月{at.Day}日 上午",
                Symptom = symptom, CustomerTried = kind == OrderKind.Install ? "" : "断电重启、检查电源线",
                SiteEnvironment = kind == OrderKind.Install ? "" : "通风橱内，220V 单相电",
                Price = 0, PriceSet = false, CreatorId = creator.Id, BranchId = creator.BranchId ?? brA.Id, CreatedAt = at,
                SalesId = creator.Role == Role.Sales ? creator.Id : null
            };
            o.Devices.Add(new OrderDevice { Seq = 1, Name = device, Sn = o.DeviceSn, Model = model });
            db.Orders.Add(o);
            created.Add(o);
            return o;
        }

        // 第一轮：先把工单存下来拿到 Id，后面的记录才能挂上去
        var oUrgent = New("扬州某药业有限公司", OrderStatus.Pending, sal, now.AddHours(-2), urgency: Urgency.Urgent, model: "HTR-500",
            address: "江苏省扬州市邗江区望江路 100 号", lat: 32.3771, lng: 119.4127);
        var oPending = New("镇江某高校实验室", OrderStatus.Pending, dir, now.AddMinutes(-40), ServiceType.Remote, device: "搅拌反应器", model: "HTS-100",
            symptom: "搅拌时有异响，转速上不去");
        var oAccepted = New("无锡某化工研究院", OrderStatus.Accepted, sal, T(1, 10), device: "搅拌反应器", model: "HTS-200",
            symptom: "电机过热保护频繁动作", address: "江苏省无锡市滨湖区建筑路 777 号", lat: 31.5300, lng: 120.2860);
        var oOnsite = New("苏州某生物科技有限公司", OrderStatus.InProgress, sal, T(2, 9, 30));
        var oCharge = New("常州某制药有限公司", OrderStatus.InProgress, sal, T(4, 14), ServiceType.Remote, symptom: "压力表读数不稳，怀疑密封圈老化",
            address: "江苏省常州市新北区黄河西路 8 号", lat: 31.8300, lng: 119.9740);
        var oFactory = New("南京某新材料有限公司", OrderStatus.InProgress, dir, T(5, 11), ServiceType.Factory, model: "HTR-1000",
            symptom: "安全阀起跳压力偏低", address: "江苏省南京市江宁区秣周东路 12 号", lat: 31.8610, lng: 118.8230);
        var oHold = New("南通某精细化工有限公司", OrderStatus.OnHold, sal, T(6, 9), symptom: "釜盖密封面有划痕，保压掉压",
            address: "江苏省南通市崇川区工农路 55 号", lat: 31.9800, lng: 120.8940);
        var oSubmitted = New("泰州某医药研发中心", OrderStatus.Submitted, sal, T(7, 10), ServiceType.Remote, device: "搅拌反应器", model: "HTS-100",
            symptom: "温控表显示跳变");
        var oClosedPay = New("昆山某电子材料有限公司", OrderStatus.Closed, sal, T(9, 9), symptom: "加热套不升温",
            address: "江苏省昆山市玉山镇前进西路 1 号", lat: 31.3850, lng: 120.9810);
        var oClosedFree = New("嘉兴某新能源有限公司", OrderStatus.Closed, dir, T(12, 15), ServiceType.Remote, symptom: "软件界面报通讯超时");
        var oInstall = New("盐城某检测中心", OrderStatus.Accepted, sup, T(1, 16), device: "高压反应釜", model: "HTR-500",
            symptom: "2 台设备，客户已备好水电气", kind: OrderKind.Install, address: "江苏省盐城市亭湖区希望大道 99 号", lat: 33.3900, lng: 120.1600);
        // 上个月的两张，让统计里「比上月」有数可比
        var lastMonth = new DateTime(now.Year, now.Month, 1).AddDays(-10);
        var oPrev1 = New("苏州某生物科技有限公司", OrderStatus.Closed, sal, lastMonth.AddHours(10), ServiceType.Remote, symptom: "搅拌转速显示不准");
        var oPrev2 = New("常州某制药有限公司", OrderStatus.Closed, sal, lastMonth.AddDays(2).AddHours(14), symptom: "釜体夹套渗漏",
            address: "江苏省常州市新北区黄河西路 8 号", lat: 31.8300, lng: 119.9740);
        // v2.28 分公司：二分公司自己的单，加上两张跨分公司的
        var oB1 = New("杭州某材料研究所", OrderStatus.Pending, salB, now.AddHours(-1), ServiceType.Remote, device: "搅拌反应器", model: "HTS-200",
            symptom: "搅拌轴密封处渗液");
        var oBCross = New("宁波某化工有限公司", OrderStatus.InProgress, salB, T(2, 11), model: "HTR-500", symptom: "升压到 3MPa 后压力缓慢下降",
            address: "浙江省宁波市镇海区庄市大道 1818 号", lat: 29.9500, lng: 121.6100);
        var oBDone = New("湖州某新能源有限公司", OrderStatus.Submitted, dirB, T(3, 10), ServiceType.Remote, symptom: "温控程序段设置后不执行");
        var oBClosed = New("绍兴某制药有限公司", OrderStatus.Closed, salB, T(8, 10), ServiceType.Remote, symptom: "触摸屏偶尔无响应");
        var oAAssist = New("南京某高分子材料有限公司", OrderStatus.InProgress, sal, T(1, 9), model: "HTR-1000", symptom: "两台釜同时报搅拌过载，需要两人拆检",
            address: "江苏省南京市栖霞区仙林大道 163 号", lat: 32.1100, lng: 118.9300);
        await db.SaveChangesAsync();

        void Log(WorkOrder o, Employee actor, string text, OrderStatus to, DateTime at, LogKind kind = LogKind.Status) =>
            db.StatusLogs.Add(new StatusLog { OrderId = o.Id, ActorId = actor.Id, Text = text, ToStatus = to, Time = at, Kind = kind });
        StoredFile Photo(WorkOrder o, Employee by, FileCategory cat, DateTime at, string? stage = null, AttachmentType type = AttachmentType.Other, string? name = null)
        {
            var rel = $"{at:yyyy}/{at:MM}/demo-{Guid.NewGuid():N}.png";
            var full = Path.Combine(uploadRoot, rel.Replace('/', Path.DirectorySeparatorChar));
            Directory.CreateDirectory(Path.GetDirectoryName(full)!);
            File.WriteAllBytes(full, Png);
            var f = new StoredFile
            {
                Path = rel, OriginalName = name ?? "测试照片.png", DisplayName = name, Category = cat, MimeType = "image/png", Size = Png.Length,
                UploaderId = by.Id, OrderId = o.Id, CreatedAt = at, PhotoStage = stage, AttachmentType = type
            };
            db.Files.Add(f);
            return f;
        }
        void Punch(WorkOrder o, PunchKind kind, DateTime at) => db.Punches.Add(new Punch
        {
            OrderId = o.Id, EngineerId = eng.Id, Kind = kind, Time = at, Latitude = o.Latitude, Longitude = o.Longitude, Address = o.Address,
            DistanceMeters = 35, OutOfRange = false, PhotoFile = Photo(o, eng, FileCategory.PunchPhoto, at)
        });
        void Work(WorkOrder o, DateTime at, string content) =>
            db.WorkLogs.Add(new WorkLog { OrderId = o.Id, EngineerId = eng.Id, Date = at.Date, Content = content, CreatedAt = at });
        void Claim(WorkOrder o, DateTime at, bool assigned = false)
        {
            o.AssigneeId = eng.Id; o.ClaimedAt = at;
            Log(o, assigned ? sup : eng, assigned ? $"{sup.Name} 指派给 {eng.Name} → 待启动" : $"{eng.Name} 认领 → 待启动", OrderStatus.Accepted, at);
        }
        void Start(WorkOrder o, DateTime at, string text) { o.StartedAt = at; Log(o, eng, text, OrderStatus.InProgress, at); }
        void Price(WorkOrder o, decimal price, DateTime at) { o.Price = price; o.PriceSet = true; o.PriceSetAt = at; }
        void Done(WorkOrder o, DateTime at, string cause, string solution, string? confirm = null)
        {
            o.FaultCause = cause; o.Solution = solution; o.RunStatus = RunStatus.Normal; o.SubmittedAt = at; o.CustomerConfirm = confirm;
            Log(o, eng, $"{eng.Name} 提交完工 → 待验收", OrderStatus.Submitted, at);
        }
        void Close(WorkOrder o, DateTime at) { o.ClosedAt = at; Log(o, sup, $"{sup.Name} 验收闭环 → 已闭环", OrderStatus.Closed, at); }

        var people = new[] { eng, sal, dir, sup, supA, supB, dirB, salB, engB }.ToDictionary(e => e.Id);
        foreach (var o in created) Log(o, people[o.CreatorId], "建单", OrderStatus.Pending, o.CreatedAt);

        // 待启动：主管指派，约了明天
        Claim(oAccepted, T(1, 10, 30), assigned: true);
        oAccepted.AppointmentTime = today.AddDays(1).AddHours(9).AddMinutes(30);

        // 处理中（上门）：前天、昨天、今天各到场一次；有一条暂停申请等主管审批
        Claim(oOnsite, T(2, 10));
        Start(oOnsite, T(2, 14), $"{eng.Name} 首次到场 → 处理中");
        Punch(oOnsite, PunchKind.Arrive, T(2, 14)); Punch(oOnsite, PunchKind.Leave, T(2, 17, 20));
        Work(oOnsite, T(2, 17, 20), "检查加热棒和接线端子，初步判断端子氧化，接触不良");
        Punch(oOnsite, PunchKind.Arrive, T(1, 9, 10)); Punch(oOnsite, PunchKind.Leave, T(1, 12, 30));
        Work(oOnsite, T(1, 12, 30), "更换接线端子，升温到 200℃ 正常；密封圈有老化，建议更换");
        if (now.Hour >= 11) { Punch(oOnsite, PunchKind.Arrive, today.AddHours(9).AddMinutes(5)); Punch(oOnsite, PunchKind.Leave, today.AddHours(10).AddMinutes(40)); Work(oOnsite, today.AddHours(10).AddMinutes(40), "复查升温曲线，等密封圈到货"); }
        db.OrderRequests.Add(new OrderRequest
        {
            OrderId = oOnsite.Id, Type = OrderRequestType.Hold, Status = RequestStatus.Pending, RequesterId = eng.Id, CreatedAt = now.AddMinutes(-30),
            HoldReasonType = HoldReasonType.WaitParts, Note = "密封圈要从厂里发，预计 3 天到"
        });

        // 处理中（远程）：工程师判断要收费，等销售报价，已经拖了 3 天
        Claim(oCharge, T(4, 15));
        Start(oCharge, T(4, 15, 30), $"{eng.Name} 开始处理 → 处理中");
        Work(oCharge, T(4, 17), "远程指导客户做保压试验，确认密封圈老化");
        db.OrderCharges.Add(new OrderCharge
        {
            OrderId = oCharge.Id, Status = ChargeStatus.Quoting, RequesterId = eng.Id, Reason = "设备已过保，需更换密封圈和压力表", CreatedAt = T(3, 9), SalesId = sal.Id
        });
        Log(oCharge, eng, $"{eng.Name} 判断本单需要收费，交给 {sal.Name} 报价", OrderStatus.InProgress, T(3, 9), LogKind.Info);

        // 处理中（返厂）：客户寄出、工厂收货，正在检测维修
        Claim(oFactory, T(5, 13));
        db.FactoryRecords.Add(new FactoryRecord { OrderId = oFactory.Id, Node = FactoryNode.CustomerShipped, OperatorId = eng.Id, Time = T(4, 16), Courier = "顺丰", TrackingNo = "SF1423889022170" });
        Log(oFactory, eng, $"{eng.Name} 记录客户寄出（顺丰 SF1423889022170）", OrderStatus.Accepted, T(4, 16), LogKind.Factory);
        db.FactoryRecords.Add(new FactoryRecord { OrderId = oFactory.Id, Node = FactoryNode.FactoryReceived, OperatorId = eng.Id, Time = T(2, 10) });
        Photo(oFactory, eng, FileCategory.FactoryReceivePhoto, T(2, 10));
        Start(oFactory, T(2, 10), $"{eng.Name} 工厂收货 → 处理中");

        // 暂停：等备件
        Claim(oHold, T(6, 10));
        Start(oHold, T(5, 9, 30), $"{eng.Name} 首次到场 → 处理中");
        Punch(oHold, PunchKind.Arrive, T(5, 9, 30)); Punch(oHold, PunchKind.Leave, T(5, 11, 45));
        Work(oHold, T(5, 11, 45), "确认釜盖密封面划痕，需要返修釜盖");
        oHold.HoldFromStatus = OrderStatus.InProgress; oHold.HoldAt = T(4, 10); oHold.HoldById = sup.Id;
        oHold.HoldReasonType = HoldReasonType.WaitParts; oHold.HoldReason = "釜盖返修，预计下周到";
        Log(oHold, sup, $"{sup.Name} 标为暂停搁置 → 暂停搁置（等备件：釜盖返修，预计下周到）", OrderStatus.OnHold, T(4, 10), LogKind.Hold);

        // 待验收：远程，3 天前提交，还没定价
        Claim(oSubmitted, T(7, 11));
        Start(oSubmitted, T(6, 9), $"{eng.Name} 开始处理 → 处理中");
        Work(oSubmitted, T(3, 15), "远程指导更换热电偶，观察 2 小时显示稳定");
        Photo(oSubmitted, eng, FileCategory.ProcessPhoto, T(3, 15, 30));
        Done(oSubmitted, T(3, 15, 30), "热电偶接触不良", "指导客户更换热电偶并重新紧固", "电话确认");

        // 已闭环（收费 3200）：上门，收费确认四步都走完
        Claim(oClosedPay, T(9, 10));
        Start(oClosedPay, T(8, 9), $"{eng.Name} 首次到场 → 处理中");
        Punch(oClosedPay, PunchKind.Arrive, T(8, 9)); Punch(oClosedPay, PunchKind.Leave, T(8, 15, 30));
        Work(oClosedPay, T(8, 15, 30), "更换加热套和温控模块，连续运行 2 小时正常");
        db.OrderCharges.Add(new OrderCharge
        {
            OrderId = oClosedPay.Id, Status = ChargeStatus.Confirmed, RequesterId = eng.Id, Reason = "过保，更换加热套和温控模块", CreatedAt = T(8, 10),
            SalesId = sal.Id, Amount = 3200, QuoteNote = "含上门", QuotedAt = T(8, 11), DirectorId = dir.Id, Paid = true, ReviewedAt = T(8, 13),
            SupervisorId = sup.Id, ConfirmedAt = T(8, 14)
        });
        Price(oClosedPay, 3200, T(8, 14));
        Photo(oClosedPay, eng, FileCategory.ProcessPhoto, T(8, 15), "Before"); Photo(oClosedPay, eng, FileCategory.ProcessPhoto, T(8, 15, 20), "After");
        Photo(oClosedPay, eng, FileCategory.Attachment, T(8, 15, 25), type: AttachmentType.OnsiteRepairForm, name: "现场维修登记表.png");
        Done(oClosedPay, T(8, 15, 40), "加热套烧断", "更换加热套和温控模块");
        Close(oClosedPay, T(7, 9, 30));

        // 已闭环（保内免费）：远程
        Claim(oClosedFree, T(12, 16));
        Start(oClosedFree, T(11, 9), $"{eng.Name} 开始处理 → 处理中");
        Work(oClosedFree, T(11, 11), "远程升级通讯驱动，恢复正常");
        Photo(oClosedFree, eng, FileCategory.ProcessPhoto, T(11, 11));
        Done(oClosedFree, T(11, 11, 10), "通讯驱动版本过旧", "远程升级驱动", "微信确认");
        Price(oClosedFree, 0, T(10, 9));
        Close(oClosedFree, T(10, 9, 5));

        // 安装调试：主管建单并直接指派
        Claim(oInstall, T(1, 16), assigned: true);

        // 上个月的两张
        foreach (var (o, price) in new[] { (oPrev1, 0m), (oPrev2, 1800m) })
        {
            var c = o.CreatedAt;
            Claim(o, c.AddHours(1));
            Start(o, c.AddHours(3), $"{eng.Name} 开始处理 → 处理中");
            Work(o, c.AddDays(1), "处理完成，运行正常");
            Photo(o, eng, FileCategory.ProcessPhoto, c.AddDays(1));
            Done(o, c.AddDays(1).AddHours(1), "部件老化", "更换部件", o.ServiceType == ServiceType.Remote ? "电话确认" : null);
            Price(o, price, c.AddDays(2));
            Close(o, c.AddDays(2).AddHours(1));
        }

        // ---------- v2.28 分公司 ----------
        // 二分公司的单，派给了一分公司的工程师（跨分公司指派）：他照常打卡干活；一分的主管只能看，二分的主管来验收
        oBCross.AssigneeId = eng.Id; oBCross.ClaimedAt = T(2, 13);
        Log(oBCross, supB, $"{supB.Name} 指派给 {eng.Name} → 待启动", OrderStatus.Accepted, T(2, 13));
        Start(oBCross, T(1, 14), $"{eng.Name} 首次到场 → 处理中");
        Punch(oBCross, PunchKind.Arrive, T(1, 14)); Punch(oBCross, PunchKind.Leave, T(1, 17, 40));
        Work(oBCross, T(1, 17, 40), "保压试验确认釜盖密封垫老化，已报备件");

        // 二分公司自己的：待验收一张、已闭环一张（二分工程师处理，二分主管验收）
        void ByB(WorkOrder o, DateTime claim, DateTime start, DateTime done, string work, string cause, string solution)
        {
            o.AssigneeId = engB.Id; o.ClaimedAt = claim;
            Log(o, engB, $"{engB.Name} 认领 → 待启动", OrderStatus.Accepted, claim);
            o.StartedAt = start; Log(o, engB, $"{engB.Name} 开始处理 → 处理中", OrderStatus.InProgress, start);
            db.WorkLogs.Add(new WorkLog { OrderId = o.Id, EngineerId = engB.Id, Date = done.Date, Content = work, CreatedAt = done });
            Photo(o, engB, FileCategory.ProcessPhoto, done);
            o.FaultCause = cause; o.Solution = solution; o.RunStatus = RunStatus.Normal; o.SubmittedAt = done; o.CustomerConfirm = "电话确认";
            Log(o, engB, $"{engB.Name} 提交完工 → 待验收", OrderStatus.Submitted, done);
        }
        ByB(oBDone, T(3, 11), T(3, 14), T(1, 16), "远程核对程序段参数，重新下载程序后正常", "程序段起始条件设置有误", "远程修改参数并重新下载程序");
        ByB(oBClosed, T(8, 11), T(8, 14), T(7, 11), "远程校准触摸屏并升级固件", "触摸屏固件版本过旧", "远程升级固件");
        Price(oBClosed, 0, T(6, 9));
        oBClosed.ClosedAt = T(6, 9, 10); Log(oBClosed, supB, $"{supB.Name} 验收闭环 → 已闭环", OrderStatus.Closed, T(6, 9, 10));

        // 一分公司的单，请二分公司的工程师来协助（跨分公司协助）
        oAAssist.AssigneeId = eng.Id; oAAssist.ClaimedAt = T(1, 9, 30);
        Log(oAAssist, supA, $"{supA.Name} 指派给 {eng.Name} → 待启动", OrderStatus.Accepted, T(1, 9, 30));
        db.OrderAssistants.Add(new OrderAssistant { OrderId = oAAssist.Id, EngineerId = engB.Id, AddedById = supA.Id, AddedAt = T(1, 9, 30) });
        Log(oAAssist, supA, $"{supA.Name} 添加协助人 {engB.Name}", OrderStatus.Accepted, T(1, 9, 31), LogKind.Info);
        if (now.Hour >= 9)
        {
            Start(oAAssist, today.AddHours(8).AddMinutes(40), $"{eng.Name} 首次到场 → 处理中");
            Punch(oAAssist, PunchKind.Arrive, today.AddHours(8).AddMinutes(40));
            db.Punches.Add(new Punch
            {
                OrderId = oAAssist.Id, EngineerId = engB.Id, Kind = PunchKind.Arrive, Time = today.AddHours(8).AddMinutes(45), Latitude = oAAssist.Latitude, Longitude = oAAssist.Longitude,
                Address = oAAssist.Address, DistanceMeters = 42, OutOfRange = false, PhotoFile = Photo(oAAssist, engB, FileCategory.PunchPhoto, today.AddHours(8).AddMinutes(45))
            });
        }
        else oAAssist.Status = OrderStatus.Accepted;

        await db.SaveChangesAsync();
        var tail = added.Count == 0 ? "" : $"；新建测试账号 {added.Count} 个：{string.Join("、", added)}，还没有密码，请到电脑后台「账号管理」里给它们设置密码";
        return $"已生成测试工单 {created.Count} 张（客户名以「{CustomerPrefix}」开头，工单号以「{NoPrefix}」开头）；测试分公司：{BranchA}、{BranchB}{tail}";
    }
}
