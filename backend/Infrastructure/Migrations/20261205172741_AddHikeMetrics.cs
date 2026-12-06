using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddHikeMetrics : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "HikeMetrics",
                schema: "dbo",
                columns: table => new
                {
                    HikeId = table.Column<int>(type: "integer", nullable: false),
                    StartedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    EndedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    UtcOffsetMinutes = table.Column<int>(type: "integer", nullable: true),
                    LocalDate = table.Column<DateOnly>(type: "date", nullable: false),
                    PathFingerprint = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    CountedKm = table.Column<decimal>(type: "numeric(10,3)", precision: 10, scale: 3, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_HikeMetrics", x => x.HikeId);
                    table.ForeignKey(
                        name: "FK_HikeMetrics_Hikes_HikeId",
                        column: x => x.HikeId,
                        principalSchema: "dbo",
                        principalTable: "Hikes",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_HikeMetrics_LocalDate",
                schema: "dbo",
                table: "HikeMetrics",
                column: "LocalDate");

            migrationBuilder.CreateIndex(
                name: "IX_HikeMetrics_PathFingerprint",
                schema: "dbo",
                table: "HikeMetrics",
                column: "PathFingerprint");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "HikeMetrics",
                schema: "dbo");
        }
    }
}
