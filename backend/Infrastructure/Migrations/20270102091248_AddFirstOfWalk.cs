using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddFirstOfWalk : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "WalkedByOther",
                schema: "dbo",
                table: "TrailContributions",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "FirstOfWalk",
                schema: "dbo",
                table: "CompletedTrails",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            // keep-comment: who was first so far, from the laps there are
            migrationBuilder.Sql("""
                UPDATE dbo."CompletedTrails" AS lap SET "FirstOfWalk" = TRUE
                WHERE lap."Id" IN (
                    SELECT MIN(c."Id") FROM dbo."CompletedTrails" AS c
                    JOIN dbo."TrailContributions" AS t ON t."TrailId" = c."TrailId"
                    WHERE c."UserId" IS DISTINCT FROM t."SubmittedByUserId"
                    GROUP BY c."TrailId");

                UPDATE dbo."TrailContributions" AS t SET "WalkedByOther" = TRUE
                WHERE EXISTS (SELECT 1 FROM dbo."CompletedTrails" AS c WHERE c."TrailId" = t."TrailId" AND c."FirstOfWalk");
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "WalkedByOther",
                schema: "dbo",
                table: "TrailContributions");

            migrationBuilder.DropColumn(
                name: "FirstOfWalk",
                schema: "dbo",
                table: "CompletedTrails");
        }
    }
}
