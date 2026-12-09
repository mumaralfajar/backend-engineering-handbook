using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Belajar.DataAccessApi.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddItemReorderPoint : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<decimal>(
                name: "ReorderPoint",
                table: "Items",
                type: "decimal(18,4)",
                precision: 18,
                scale: 4,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddCheckConstraint(
                name: "CK_Items_ReorderPoint_NonNegative",
                table: "Items",
                sql: "[ReorderPoint] >= 0");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Items_ReorderPoint_NonNegative",
                table: "Items");

            migrationBuilder.DropColumn(
                name: "ReorderPoint",
                table: "Items");
        }
    }
}
