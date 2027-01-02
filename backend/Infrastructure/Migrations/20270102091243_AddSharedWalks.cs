using Microsoft.EntityFrameworkCore.Migrations;
using NetTopologySuite.Geometries;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddSharedWalks : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "SharedWalks",
                schema: "dbo",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    UserId = table.Column<int>(type: "integer", nullable: false),
                    SharedHikeId = table.Column<int>(type: "integer", nullable: false),
                    WalkedHikeId = table.Column<int>(type: "integer", nullable: true),
                    Covered = table.Column<MultiLineString>(type: "geometry(MultiLineString, 4326)", nullable: true),
                    Completed = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SharedWalks", x => x.Id);
                    table.ForeignKey(
                        name: "FK_SharedWalks_Hikes_WalkedHikeId",
                        column: x => x.WalkedHikeId,
                        principalSchema: "dbo",
                        principalTable: "Hikes",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_SharedWalks_Users_UserId",
                        column: x => x.UserId,
                        principalSchema: "dbo",
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_SharedWalks_UserId_SharedHikeId",
                schema: "dbo",
                table: "SharedWalks",
                columns: new[] { "UserId", "SharedHikeId" });

            migrationBuilder.CreateIndex(
                name: "IX_SharedWalks_WalkedHikeId",
                schema: "dbo",
                table: "SharedWalks",
                column: "WalkedHikeId",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "SharedWalks",
                schema: "dbo");
        }
    }
}
