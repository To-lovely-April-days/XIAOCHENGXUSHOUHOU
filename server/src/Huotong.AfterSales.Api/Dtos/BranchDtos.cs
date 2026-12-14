namespace Huotong.AfterSales.Api.Dtos;

// ---------- v2.27 分公司 ----------

/// <summary>下拉框里的一项</summary>
public class BranchOption
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
}

public class BranchDto : BranchOption
{
    public bool Enabled { get; set; }
    public DateTime CreatedAt { get; set; }
    /// <summary>在职的人数</summary>
    public int People { get; set; }
    /// <summary>各岗位在职人数的一句话：「售后主管 1 · 销售主管 1 · 销售 3 · 售后工程师 6」</summary>
    public string PeopleText { get; set; } = "";
    /// <summary>有没有售后主管 / 销售主管（没有的话派单、收费审核会卡住）</summary>
    public bool HasSupervisor { get; set; }
    public bool HasSalesManager { get; set; }
    /// <summary>没结束的工单数</summary>
    public int OpenOrders { get; set; }
    public int TotalOrders { get; set; }
    public int Customers { get; set; }
}

public class BranchListDto
{
    public List<BranchDto> Items { get; set; } = new();
    /// <summary>总部的人数（管理员 / 总经理 / 助理）</summary>
    public int HeadquartersPeople { get; set; }
    /// <summary>普通岗位但还没归到任何分公司的人数（有分公司之后应该是 0）</summary>
    public int Unassigned { get; set; }
}

public class BranchSaveRequest
{
    public string? Name { get; set; }
    public bool? Enabled { get; set; }
}
