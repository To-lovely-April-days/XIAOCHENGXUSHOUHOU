using System.Text.Json;
using System.Text.RegularExpressions;
using Huotong.AfterSales.Api.Data;
using Huotong.AfterSales.Api.Domain;
using Huotong.AfterSales.Api.Dtos;
using Huotong.AfterSales.Api.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace Huotong.AfterSales.Api.Services;

/// <summary>
/// v2.14 销售的客户：每个销售只看自己的。
/// 以前工单里出现过的客户，第一次打开客户列表时自动整理进来：客户单位名称完全一样算同一家，资料取最近一张工单的。
/// 工程师、主管建的工单不进任何销售的客户列表。
/// </summary>
public class CustomerService
{
    private const int MaxDevices = 20;
    private static readonly Regex PhoneRe = new(@"^[0-9\-]{7,20}$", RegexOptions.Compiled);
    private static readonly Regex DateRe = new(@"^\d{4}-\d{2}-\d{2}$", RegexOptions.Compiled);
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private readonly AppDbContext _db;
    private readonly IClock _clock;
    private readonly OrderViewBuilder _view;

    public CustomerService(AppDbContext db, IClock clock, OrderViewBuilder view)
    {
        _db = db;
        _clock = clock;
        _view = view;
    }

    private static void NeedSales(CurrentUser user)
    {
        if (user.Role != Role.Sales) throw BizException.Forbidden("只有销售可以使用客户功能");
    }

    /// <summary>v2.18 总经理可以看全公司的客户，但不能新建、不能改</summary>
    private static void NeedView(CurrentUser user)
    {
        if (user.Role != Role.Sales && user.Role != Role.Boss) throw BizException.Forbidden("只有销售可以使用客户功能");
    }

    private static List<DeviceItemDto> ReadDevices(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return new();
        try { return JsonSerializer.Deserialize<List<DeviceItemDto>>(json, Json) ?? new(); }
        catch (JsonException) { return new(); }
    }

    private static string WriteDevices(IEnumerable<DeviceItemDto> list) => JsonSerializer.Serialize(list, Json);

    /// <summary>归这位销售的、没作废的工单（自己建的 + 分享 / 转接给他的），新的在前</summary>
    private Task<List<WorkOrder>> MyOrders(int ownerId) =>
        _db.Orders.AsNoTracking().Include(o => o.Devices)
            .Where(o => o.SalesId == ownerId && o.Status != OrderStatus.Voided)
            .OrderByDescending(o => o.CreatedAt).ThenByDescending(o => o.Id).ToListAsync();

    /// <summary>把工单里出现过、客户列表里还没有的客户补进来</summary>
    private async Task Sync(int ownerId, List<WorkOrder> orders)
    {
        // 同一位销售名下客户不能重名（唯一索引），所以查重要连别的分公司的一起看（调过分公司的销售才会碰到）
        var have = (await _db.Customers.IgnoreQueryFilters().Where(c => c.OwnerId == ownerId).Select(c => c.Name).ToListAsync()).ToHashSet();
        var added = false;
        foreach (var g in orders.GroupBy(o => o.CustomerName.Trim()))
        {
            if (g.Key.Length == 0 || have.Contains(g.Key)) continue;
            var last = g.First();
            var devices = g.SelectMany(o => o.Devices.OrderBy(d => d.Seq).ThenBy(d => d.Id))
                .Select(d => new DeviceItemDto { Name = d.Name, Sn = d.Sn, Model = d.Model })
                .GroupBy(d => (d.Name, d.Sn, d.Model)).Select(x => x.First()).Take(MaxDevices).ToList();
            _db.Customers.Add(new Customer
            {
                // v2.27 客户跟着工单的分公司走（总经理打开客户列表时也会走到这里，不能靠「当前登录人的分公司」）
                BranchId = last.BranchId, IsDemo = last.IsDemo,
                OwnerId = ownerId, Name = g.Key, ContactName = last.ContactName, ContactPhone = last.ContactPhone,
                Address = last.Address, Latitude = last.Latitude, Longitude = last.Longitude,
                ProjectNo = last.ProjectNo ?? "", SatSigned = last.SatSigned, SatDate = last.SatDate ?? "",
                DevicesJson = WriteDevices(devices), CreatedAt = g.Min(o => o.CreatedAt), UpdatedAt = last.CreatedAt
            });
            added = true;
        }
        if (added) await _db.SaveChangesAsync();
    }

    public async Task<List<CustomerListItem>> List(CurrentUser user, string? keyword, int? ownerId = null)
    {
        NeedView(user);
        if (user.Role == Role.Boss) return await ListAll(keyword, ownerId);
        var orders = await MyOrders(user.Id);
        await Sync(user.Id, orders);
        var customers = await _db.Customers.AsNoTracking().Where(c => c.OwnerId == user.Id).ToListAsync();
        var kw = (keyword ?? "").Trim();
        if (kw.Length > 0)
        {
            customers = customers.Where(c => Hit(c, kw)).ToList();
        }
        var byName = orders.GroupBy(o => o.CustomerName.Trim()).ToDictionary(g => g.Key, g => g.ToList());
        var quoting = (await _db.OrderCharges.AsNoTracking()
            .Where(c => c.Status == ChargeStatus.Quoting && c.SalesId == user.Id).Select(c => c.OrderId).ToListAsync()).ToHashSet();
        return customers.Select(c =>
        {
            var mine = byName.GetValueOrDefault(c.Name) ?? new();
            return new
            {
                Last = mine.Count > 0 ? mine[0].CreatedAt : c.UpdatedAt,
                Item = new CustomerListItem
                {
                    Id = c.Id, Name = c.Name, ContactName = c.ContactName, DeviceCount = ReadDevices(c.DevicesJson).Count,
                    OrderCount = mine.Count, ActiveCount = mine.Count(o => o.Status != OrderStatus.Closed),
                    ChargeTodo = mine.Any(o => quoting.Contains(o.Id)),
                    OwnerId = c.OwnerId, ChargeTotal = mine.Where(o => o.PriceSet).Sum(o => o.Price)
                }
            };
        }).OrderByDescending(x => x.Last).ThenByDescending(x => x.Item.Id).Select(x => x.Item).ToList();
    }

    private static bool Hit(Customer c, string kw) =>
        c.Name.Contains(kw, StringComparison.OrdinalIgnoreCase) || c.ContactName.Contains(kw, StringComparison.OrdinalIgnoreCase)
        || c.ContactPhone.Contains(kw) || c.ProjectNo.Contains(kw, StringComparison.OrdinalIgnoreCase);

    /// <summary>总经理：所有销售的客户放在一起（先把每位销售工单里的客户整理进来），可以按销售筛</summary>
    private async Task<List<CustomerListItem>> ListAll(string? keyword, int? ownerId)
    {
        var salesPeople = await _db.Employees.AsNoTracking().InScope(_db).Where(e => e.Role == Role.Sales).ToListAsync();
        var names = salesPeople.ToDictionary(e => e.Id, e => e.Name);
        var ordersBy = new Dictionary<int, List<WorkOrder>>();
        foreach (var e in salesPeople)
        {
            var orders = await MyOrders(e.Id);
            await Sync(e.Id, orders);
            ordersBy[e.Id] = orders;
        }
        var customers = (await _db.Customers.AsNoTracking().ToListAsync()).Where(c => names.ContainsKey(c.OwnerId)).ToList();
        if (ownerId != null) customers = customers.Where(c => c.OwnerId == ownerId).ToList();
        var kw = (keyword ?? "").Trim();
        if (kw.Length > 0) customers = customers.Where(c => Hit(c, kw)).ToList();
        return customers.Select(c =>
        {
            var mine = ordersBy[c.OwnerId].Where(o => o.CustomerName.Trim() == c.Name).ToList();
            return new
            {
                Last = mine.Count > 0 ? mine[0].CreatedAt : c.UpdatedAt,
                Item = new CustomerListItem
                {
                    Id = c.Id, Name = c.Name, ContactName = c.ContactName, DeviceCount = ReadDevices(c.DevicesJson).Count,
                    OrderCount = mine.Count, ActiveCount = mine.Count(o => o.Status != OrderStatus.Closed),
                    OwnerId = c.OwnerId, OwnerName = names[c.OwnerId],
                    ChargeTotal = mine.Where(o => o.PriceSet).Sum(o => o.Price)
                }
            };
        }).OrderByDescending(x => x.Last).ThenByDescending(x => x.Item.Id).Select(x => x.Item).ToList();
    }

    private async Task<Customer> Mine(int id, CurrentUser user, bool track = false)
    {
        var q = track ? _db.Customers : _db.Customers.AsNoTracking();
        // 别人的客户一律当作不存在；总经理可以看任何一位销售的客户（只读）
        if (user.Role == Role.Boss && !track) return await q.FirstOrDefaultAsync(c => c.Id == id) ?? throw BizException.NotFound("客户不存在");
        NeedSales(user);
        return await q.FirstOrDefaultAsync(c => c.Id == id && c.OwnerId == user.Id) ?? throw BizException.NotFound("客户不存在");
    }

    public async Task<CustomerDetailDto> Detail(int id, CurrentUser user)
    {
        var c = await Mine(id, user);
        var owner = await _db.Employees.AsNoTracking().Where(e => e.Id == c.OwnerId).Select(e => e.Name).FirstOrDefaultAsync() ?? "";
        var ids = (await MyOrders(c.OwnerId)).Where(o => o.CustomerName.Trim() == c.Name).Select(o => o.Id).ToList();
        var orders = await _view.Orders().Where(o => ids.Contains(o.Id))
            .OrderByDescending(o => o.CreatedAt).ThenByDescending(o => o.Id).ToListAsync();
        return new CustomerDetailDto
        {
            Id = c.Id, Name = c.Name, ContactName = c.ContactName, ContactPhone = c.ContactPhone, Address = c.Address,
            Latitude = c.Latitude, Longitude = c.Longitude, ProjectNo = c.ProjectNo, Note = c.Note,
            SatSigned = c.SatSigned, SatDate = c.SatDate, Devices = ReadDevices(c.DevicesJson),
            OrderCount = orders.Count, ChargeTotal = orders.Where(o => o.PriceSet).Sum(o => o.Price),
            NameLocked = orders.Count > 0, ReadOnly = user.Role != Role.Sales || c.OwnerId != user.Id, OwnerName = owner,
            Orders = await _view.BuildList(orders, user)
        };
    }

    private static string Req(string? v, string label, int max)
    {
        if (string.IsNullOrWhiteSpace(v)) throw BizException.BadRequest($"请填写{label}");
        var s = v.Trim();
        if (s.Length > max) throw BizException.BadRequest($"{label}不能超过 {max} 个字");
        return s;
    }

    private static string Opt(string? v, string label, int max)
    {
        var s = (v ?? "").Trim();
        if (s.Length > max) throw BizException.BadRequest($"{label}不能超过 {max} 个字");
        return s;
    }

    private static void Apply(Customer c, SaveCustomerRequest r)
    {
        c.ContactName = Req(r.ContactName, "联系人", 50);
        var phone = Req(r.ContactPhone, "联系电话", 24).Replace(" ", "");
        if (!PhoneRe.IsMatch(phone)) throw BizException.BadRequest("联系电话格式不正确");
        c.ContactPhone = phone;
        c.ProjectNo = Req(r.ProjectNo, "项目编号", 50);
        c.Address = Opt(r.Address, "客户地址", 300);
        var hasPoint = r.Latitude is >= -90 and <= 90 && r.Longitude is >= -180 and <= 180 && (r.Latitude != 0 || r.Longitude != 0);
        c.Latitude = c.Address.Length > 0 && hasPoint ? r.Latitude : null;
        c.Longitude = c.Address.Length > 0 && hasPoint ? r.Longitude : null;
        c.Note = Opt(r.Note, "备注", 500);
        c.SatSigned = r.SatSigned;
        var sat = (r.SatDate ?? "").Trim();
        if (sat.Length > 0 && !DateRe.IsMatch(sat)) throw BizException.BadRequest("SAT 日期格式应为 yyyy-MM-dd");
        c.SatDate = r.SatSigned == null ? "" : sat;
        var devices = (r.Devices ?? new()).Select(d => new DeviceItemDto
        {
            Name = Opt(d.Name, "设备名称", 100), Sn = Opt(d.Sn, "设备编号", 100), Model = Opt(d.Model, "设备型号", 100)
        }).Where(d => d.Name.Length + d.Sn.Length + d.Model.Length > 0).ToList();
        if (devices.Count > MaxDevices) throw BizException.BadRequest($"设备最多 {MaxDevices} 台");
        c.DevicesJson = WriteDevices(devices);
    }

    public async Task<CustomerDetailDto> Create(SaveCustomerRequest r, CurrentUser user)
    {
        NeedSales(user);
        var name = Req(r.Name, "客户单位", 100);
        if (await _db.Customers.IgnoreQueryFilters().AnyAsync(c => c.OwnerId == user.Id && c.Name == name)) throw BizException.Conflict("已经有这个客户了");
        var now = _clock.Now;
        var c = new Customer { OwnerId = user.Id, Name = name, CreatedAt = now, UpdatedAt = now };
        Apply(c, r);
        _db.Customers.Add(c);
        await _db.SaveChangesAsync();
        return await Detail(c.Id, user);
    }

    public async Task<CustomerDetailDto> Update(int id, SaveCustomerRequest r, CurrentUser user)
    {
        var c = await Mine(id, user, track: true);
        var name = Req(r.Name, "客户单位", 100);
        if (name != c.Name)
        {
            if (await _db.Orders.AnyAsync(o => o.SalesId == user.Id && o.Status != OrderStatus.Voided && o.CustomerName == c.Name))
                throw BizException.BadRequest("这个客户已经有工单，客户单位名称不能改");
            if (await _db.Customers.AnyAsync(x => x.OwnerId == user.Id && x.Name == name && x.Id != id)) throw BizException.Conflict("已经有这个客户了");
            c.Name = name;
        }
        Apply(c, r);
        c.UpdatedAt = _clock.Now;
        await _db.SaveChangesAsync();
        return await Detail(id, user);
    }
}
