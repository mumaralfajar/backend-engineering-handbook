using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Belajar.DataAccessApi.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddStockCardIndex : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_StockMovements_ItemId",
                table: "StockMovements");

            migrationBuilder.CreateIndex(
                name: "IX_StockMovements_StockCard",
                table: "StockMovements",
                columns: new[] { "ItemId", "WarehouseId", "OccurredAtUtc" })
                .Annotation("SqlServer:Include", new[] { "MovementType", "Quantity", "SourceDocument" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_StockMovements_StockCard",
                table: "StockMovements");

            migrationBuilder.CreateIndex(
                name: "IX_StockMovements_ItemId",
                table: "StockMovements",
                column: "ItemId");
        }
    }
}
