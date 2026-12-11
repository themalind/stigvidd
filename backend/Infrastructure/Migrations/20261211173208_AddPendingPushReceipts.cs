using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddPendingPushReceipts : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "PendingPushReceipts",
                schema: "dbo",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    UserPushTokenId = table.Column<int>(type: "integer", nullable: false),
                    TicketId = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    SentAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PendingPushReceipts", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PendingPushReceipts_UserPushTokens_UserPushTokenId",
                        column: x => x.UserPushTokenId,
                        principalSchema: "dbo",
                        principalTable: "UserPushTokens",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_PendingPushReceipts_SentAt",
                schema: "dbo",
                table: "PendingPushReceipts",
                column: "SentAt");

            migrationBuilder.CreateIndex(
                name: "IX_PendingPushReceipts_UserPushTokenId",
                schema: "dbo",
                table: "PendingPushReceipts",
                column: "UserPushTokenId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PendingPushReceipts",
                schema: "dbo");
        }
    }
}
