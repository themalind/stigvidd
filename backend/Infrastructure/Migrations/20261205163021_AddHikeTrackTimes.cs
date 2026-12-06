using System;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddHikeTrackTimes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "HikeTrackTimes",
                schema: "dbo",
                columns: table => new
                {
                    HikeId = table.Column<int>(type: "integer", nullable: false),
                    StartedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UtcOffsetMinutes = table.Column<int>(type: "integer", nullable: true),
                    PointOffsetsSeconds = table.Column<List<int>>(type: "integer[]", nullable: false),
                    SegmentStarts = table.Column<List<int>>(type: "integer[]", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_HikeTrackTimes", x => x.HikeId);
                    table.ForeignKey(
                        name: "FK_HikeTrackTimes_Hikes_HikeId",
                        column: x => x.HikeId,
                        principalSchema: "dbo",
                        principalTable: "Hikes",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "HikeTrackTimes",
                schema: "dbo");
        }
    }
}
