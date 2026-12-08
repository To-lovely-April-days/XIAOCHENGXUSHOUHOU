using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Huotong.AfterSales.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class V28_OrderSales : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "SalesId",
                table: "WorkOrders",
                type: "INTEGER",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "SalesSharedAt",
                table: "WorkOrders",
                type: "TEXT",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "SalesSharedById",
                table: "WorkOrders",
                type: "INTEGER",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_WorkOrders_SalesId",
                table: "WorkOrders",
                column: "SalesId");

            migrationBuilder.CreateIndex(
                name: "IX_WorkOrders_SalesSharedById",
                table: "WorkOrders",
                column: "SalesSharedById");

            migrationBuilder.AddForeignKey(
                name: "FK_WorkOrders_Employees_SalesId",
                table: "WorkOrders",
                column: "SalesId",
                principalTable: "Employees",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_WorkOrders_Employees_SalesSharedById",
                table: "WorkOrders",
                column: "SalesSharedById",
                principalTable: "Employees",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            // 以前销售建的工单：归建单的那位销售（售后建的单保持空，等分享）
            migrationBuilder.Sql(@"UPDATE ""WorkOrders"" SET ""SalesId"" = ""CreatorId""
                WHERE ""CreatorId"" IN (SELECT ""Id"" FROM ""Employees"" WHERE ""Role"" = 'Sales');");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_WorkOrders_Employees_SalesId",
                table: "WorkOrders");

            migrationBuilder.DropForeignKey(
                name: "FK_WorkOrders_Employees_SalesSharedById",
                table: "WorkOrders");

            migrationBuilder.DropIndex(
                name: "IX_WorkOrders_SalesId",
                table: "WorkOrders");

            migrationBuilder.DropIndex(
                name: "IX_WorkOrders_SalesSharedById",
                table: "WorkOrders");

            migrationBuilder.DropColumn(
                name: "SalesId",
                table: "WorkOrders");

            migrationBuilder.DropColumn(
                name: "SalesSharedAt",
                table: "WorkOrders");

            migrationBuilder.DropColumn(
                name: "SalesSharedById",
                table: "WorkOrders");
        }
    }
}
