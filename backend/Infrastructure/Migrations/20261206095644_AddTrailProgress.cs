using System;
using Microsoft.EntityFrameworkCore.Migrations;
using NetTopologySuite.Geometries;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddTrailProgress : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "CompletedTrails",
                schema: "dbo",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    UserId = table.Column<int>(type: "integer", nullable: false),
                    TrailId = table.Column<int>(type: "integer", nullable: true),
                    HikeId = table.Column<int>(type: "integer", nullable: true),
                    Coverage = table.Column<decimal>(type: "numeric(5,2)", precision: 5, scale: 2, nullable: false),
                    CompletedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    SingleHike = table.Column<bool>(type: "boolean", nullable: false),
                    TrailLengthKm = table.Column<decimal>(type: "numeric(10,3)", precision: 10, scale: 3, nullable: false),
                    Classification = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CompletedTrails", x => x.Id);
                    table.ForeignKey(
                        name: "FK_CompletedTrails_Hikes_HikeId",
                        column: x => x.HikeId,
                        principalSchema: "dbo",
                        principalTable: "Hikes",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_CompletedTrails_Trails_TrailId",
                        column: x => x.TrailId,
                        principalSchema: "dbo",
                        principalTable: "Trails",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_CompletedTrails_Users_UserId",
                        column: x => x.UserId,
                        principalSchema: "dbo",
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "TrailProgress",
                schema: "dbo",
                columns: table => new
                {
                    UserId = table.Column<int>(type: "integer", nullable: false),
                    TrailId = table.Column<int>(type: "integer", nullable: false),
                    Covered = table.Column<MultiLineString>(type: "geometry(MultiLineString, 4326)", nullable: true),
                    CoveragePercent = table.Column<decimal>(type: "numeric(5,2)", precision: 5, scale: 2, nullable: false),
                    TrailFingerprint = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    Version = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TrailProgress", x => new { x.UserId, x.TrailId });
                    table.ForeignKey(
                        name: "FK_TrailProgress_Trails_TrailId",
                        column: x => x.TrailId,
                        principalSchema: "dbo",
                        principalTable: "Trails",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_TrailProgress_Users_UserId",
                        column: x => x.UserId,
                        principalSchema: "dbo",
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "TrailProgressHikes",
                schema: "dbo",
                columns: table => new
                {
                    TrailId = table.Column<int>(type: "integer", nullable: false),
                    HikeId = table.Column<int>(type: "integer", nullable: false),
                    UserId = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TrailProgressHikes", x => new { x.TrailId, x.HikeId });
                    table.ForeignKey(
                        name: "FK_TrailProgressHikes_Hikes_HikeId",
                        column: x => x.HikeId,
                        principalSchema: "dbo",
                        principalTable: "Hikes",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_TrailProgressHikes_Trails_TrailId",
                        column: x => x.TrailId,
                        principalSchema: "dbo",
                        principalTable: "Trails",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_TrailProgressHikes_Users_UserId",
                        column: x => x.UserId,
                        principalSchema: "dbo",
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_CompletedTrails_HikeId",
                schema: "dbo",
                table: "CompletedTrails",
                column: "HikeId");

            migrationBuilder.CreateIndex(
                name: "IX_CompletedTrails_TrailId",
                schema: "dbo",
                table: "CompletedTrails",
                column: "TrailId");

            migrationBuilder.CreateIndex(
                name: "IX_CompletedTrails_UserId_TrailId",
                schema: "dbo",
                table: "CompletedTrails",
                columns: new[] { "UserId", "TrailId" });

            migrationBuilder.CreateIndex(
                name: "IX_TrailProgress_TrailId",
                schema: "dbo",
                table: "TrailProgress",
                column: "TrailId");

            migrationBuilder.CreateIndex(
                name: "IX_TrailProgressHikes_HikeId",
                schema: "dbo",
                table: "TrailProgressHikes",
                column: "HikeId");

            migrationBuilder.CreateIndex(
                name: "IX_TrailProgressHikes_UserId",
                schema: "dbo",
                table: "TrailProgressHikes",
                column: "UserId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "CompletedTrails",
                schema: "dbo");

            migrationBuilder.DropTable(
                name: "TrailProgress",
                schema: "dbo");

            migrationBuilder.DropTable(
                name: "TrailProgressHikes",
                schema: "dbo");
        }
    }
}
