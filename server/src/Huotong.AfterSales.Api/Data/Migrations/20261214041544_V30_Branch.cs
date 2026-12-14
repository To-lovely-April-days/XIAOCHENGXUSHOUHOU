using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Huotong.AfterSales.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class V30_Branch : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "BranchId",
                table: "WorkOrders",
                type: "INTEGER",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "BranchId",
                table: "Registrations",
                type: "INTEGER",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "BranchId",
                table: "Employees",
                type: "INTEGER",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "BranchId",
                table: "Customers",
                type: "INTEGER",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "Branches",
                columns: table => new
                {
                    Id = table.Column<int>(type: "INTEGER", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true),
                    Name = table.Column<string>(type: "TEXT", maxLength: 50, nullable: false),
                    Enabled = table.Column<bool>(type: "INTEGER", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "TEXT", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Branches", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_WorkOrders_BranchId",
                table: "WorkOrders",
                column: "BranchId");

            migrationBuilder.CreateIndex(
                name: "IX_Employees_BranchId",
                table: "Employees",
                column: "BranchId");

            migrationBuilder.CreateIndex(
                name: "IX_Customers_BranchId",
                table: "Customers",
                column: "BranchId");

            migrationBuilder.CreateIndex(
                name: "IX_Branches_Name",
                table: "Branches",
                column: "Name",
                unique: true);

            // 已经在用的库：先建一个「默认分公司」，把现有的人、工单、客户都放进去，这样升级完大家看到的和升级前一样。
            // 之后管理员在电脑后台建好各分公司、把人挪过去，分公司隔离才逐步生效。
            // 留在总部（BranchId 为空，看全部）的：总经理、总经理助理、有管理员权限的主管。
            // 全新的库（没有任何员工）不建，等管理员自己建第一个分公司。
            migrationBuilder.Sql(@"INSERT INTO ""Branches"" (""Name"", ""Enabled"", ""CreatedAt"")
                SELECT '默认分公司', 1, datetime('now', '+8 hours') WHERE EXISTS (SELECT 1 FROM ""Employees"");");
            migrationBuilder.Sql(@"UPDATE ""Employees"" SET ""BranchId"" = (SELECT MIN(""Id"") FROM ""Branches"")
                WHERE ""Role"" IN ('Engineer', 'Sales') OR (""Role"" = 'Supervisor' AND ""IsAdmin"" = 0);");
            migrationBuilder.Sql(@"UPDATE ""WorkOrders"" SET ""BranchId"" = (SELECT MIN(""Id"") FROM ""Branches"");");
            migrationBuilder.Sql(@"UPDATE ""Customers"" SET ""BranchId"" = (SELECT MIN(""Id"") FROM ""Branches"");");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "Branches");

            migrationBuilder.DropIndex(
                name: "IX_WorkOrders_BranchId",
                table: "WorkOrders");

            migrationBuilder.DropIndex(
                name: "IX_Employees_BranchId",
                table: "Employees");

            migrationBuilder.DropIndex(
                name: "IX_Customers_BranchId",
                table: "Customers");

            migrationBuilder.DropColumn(
                name: "BranchId",
                table: "WorkOrders");

            migrationBuilder.DropColumn(
                name: "BranchId",
                table: "Registrations");

            migrationBuilder.DropColumn(
                name: "BranchId",
                table: "Employees");

            migrationBuilder.DropColumn(
                name: "BranchId",
                table: "Customers");
        }
    }
}
