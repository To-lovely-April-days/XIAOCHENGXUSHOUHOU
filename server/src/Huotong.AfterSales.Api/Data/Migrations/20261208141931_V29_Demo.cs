using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Huotong.AfterSales.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class V29_Demo : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "IsDemo",
                table: "WorkOrders",
                type: "INTEGER",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "IsDemo",
                table: "Employees",
                type: "INTEGER",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "IsDemo",
                table: "Customers",
                type: "INTEGER",
                nullable: false,
                defaultValue: false);

            // 已有数据：「张辉-」测试账号（DemoData 用的手机号）、CS- 开头的测试工单、测试账号名下的客户
            migrationBuilder.Sql("UPDATE \"Employees\" SET \"IsDemo\" = 1 WHERE \"Phone\" IN ('19900000001','19900000002','19900000003','19900000004','19900000005')");
            migrationBuilder.Sql("UPDATE \"WorkOrders\" SET \"IsDemo\" = 1 WHERE \"OrderNo\" LIKE 'CS-%'");
            migrationBuilder.Sql("UPDATE \"Customers\" SET \"IsDemo\" = 1 WHERE \"OwnerId\" IN (SELECT \"Id\" FROM \"Employees\" WHERE \"IsDemo\" = 1)");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "IsDemo",
                table: "WorkOrders");

            migrationBuilder.DropColumn(
                name: "IsDemo",
                table: "Employees");

            migrationBuilder.DropColumn(
                name: "IsDemo",
                table: "Customers");
        }
    }
}
