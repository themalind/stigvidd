using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddCompletedTrailLocalDate : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateOnly>(
                name: "LocalDate",
                schema: "dbo",
                table: "CompletedTrails",
                type: "date",
                nullable: true);

            // keep-comment: the day of the hike, or the day the lap was counted when the hike is deleted
            migrationBuilder.Sql("""
                UPDATE dbo."CompletedTrails" AS c
                SET "LocalDate" = COALESCE(
                    (SELECT m."LocalDate" FROM dbo."HikeMetrics" AS m WHERE m."HikeId" = c."HikeId"),
                    (c."CompletedAt" AT TIME ZONE 'UTC')::date);
                """);

            migrationBuilder.AlterColumn<DateOnly>(
                name: "LocalDate",
                schema: "dbo",
                table: "CompletedTrails",
                type: "date",
                nullable: false,
                oldClrType: typeof(DateOnly),
                oldType: "date",
                oldNullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "LocalDate",
                schema: "dbo",
                table: "CompletedTrails");
        }
    }
}
