using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DevMeet.API.Migrations
{
    /// <inheritdoc />
    public partial class AddOutboxAndSearchIndexes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "OutboxMessages",
                columns: table => new
                {
                    Id = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Type = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    PayloadJson = table.Column<string>(type: "text", nullable: false),
                    CorrelationId = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: true),
                    OccurredAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    ProcessedAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    LockedUntilUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    RetryCount = table.Column<int>(type: "integer", nullable: false),
                    NextRetryAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    LastError = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: true),
                    DeadLetteredAtUtc = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_OutboxMessages", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Activities_City_Category_Date",
                table: "Activities",
                columns: new[] { "City", "Category", "Date" });

            migrationBuilder.CreateIndex(
                name: "IX_Activities_IsCancelled_Date_Id",
                table: "Activities",
                columns: new[] { "IsCancelled", "Date", "ID" });

            migrationBuilder.CreateIndex(
                name: "IX_Activities_Price_Date",
                table: "Activities",
                columns: new[] { "Price", "Date" });

            migrationBuilder.CreateIndex(
                name: "IX_OutboxMessages_DeadLetteredAtUtc",
                table: "OutboxMessages",
                column: "DeadLetteredAtUtc");

            migrationBuilder.CreateIndex(
                name: "IX_OutboxMessages_Pending",
                table: "OutboxMessages",
                columns: new[] { "ProcessedAtUtc", "DeadLetteredAtUtc", "NextRetryAtUtc", "OccurredAtUtc" });

            migrationBuilder.Sql("""
                CREATE INDEX IF NOT EXISTS "IX_Activities_SearchVector"
                ON "Activities"
                USING GIN (to_tsvector('simple', coalesce("Title", '') || ' ' || coalesce("Description", '') || ' ' || coalesce("City", '') || ' ' || coalesce("Venue", '') || ' ' || coalesce("Category", '')));
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""DROP INDEX IF EXISTS "IX_Activities_SearchVector";""");

            migrationBuilder.DropTable(
                name: "OutboxMessages");

            migrationBuilder.DropIndex(
                name: "IX_Activities_City_Category_Date",
                table: "Activities");

            migrationBuilder.DropIndex(
                name: "IX_Activities_IsCancelled_Date_Id",
                table: "Activities");

            migrationBuilder.DropIndex(
                name: "IX_Activities_Price_Date",
                table: "Activities");
        }
    }
}
