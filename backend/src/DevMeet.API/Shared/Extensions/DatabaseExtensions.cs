using System.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Storage;

namespace DevMeet.API.Shared.Extensions;

public static class DatabaseExtensions
{
    public static string GetActivityLockKey(string activityId)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(activityId, nameof(activityId));
        return $"activity:{activityId.Trim()}";
    }

    public static async Task AcquireActivityLockAsync(
        this DatabaseFacade database,
        string activityId,
        CancellationToken ct = default)
    {
        var lockKey = GetActivityLockKey(activityId);

        if (database.IsNpgsql())
        {
            await database.ExecuteSqlInterpolatedAsync(
                $"SELECT pg_advisory_xact_lock(hashtext({lockKey}))", ct);
        }
        else if (database.IsSqlServer())
        {
            var resultParam = new SqlParameter
            {
                ParameterName = "@lockResult",
                SqlDbType = SqlDbType.Int,
                Direction = ParameterDirection.Output
            };
            var resourceParam = new SqlParameter("@resource", SqlDbType.NVarChar, 255) { Value = lockKey };

            await database.ExecuteSqlRawAsync(
                "EXEC @lockResult = sp_getapplock @Resource = @resource, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000",
                [resultParam, resourceParam],
                ct);

            var lockCode = resultParam.Value is int code ? code : -999;
            if (lockCode < 0)
            {
                throw new TimeoutException($"Failed to acquire SQL Server application lock '{lockKey}' (sp_getapplock returned {lockCode}).");
            }
        }
    }

    public static bool IsSqlServerConnection(IConfiguration config, string? connectionString)
    {
        var provider = config["DatabaseProvider"];
        if (string.Equals(provider, "SqlServer", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(provider, "AzureSql", StringComparison.OrdinalIgnoreCase))
            return true;

        if (string.IsNullOrWhiteSpace(connectionString))
            return false;

        return connectionString.Contains("database.windows.net", StringComparison.OrdinalIgnoreCase)
            || connectionString.Contains("Server=tcp:", StringComparison.OrdinalIgnoreCase)
            || connectionString.Contains("Initial Catalog=", StringComparison.OrdinalIgnoreCase);
    }

    public static async Task ApplyDatabaseMigrationsAsync(this WebApplication app, CancellationToken ct = default)
    {
        var shouldMigrate = app.Configuration.GetValue<bool>(
            "ApplyMigrationsOnStartup",
            defaultValue: app.Environment.IsDevelopment() || app.Environment.IsEnvironment("Docker"));

        if (!shouldMigrate)
            return;

        var connectionString = app.Configuration.GetConnectionString("DefaultConnection")
            ?? app.Configuration.GetSection("ConnectionStrings:DefaultConnection").Value;

        if (string.IsNullOrWhiteSpace(connectionString))
            return;

        await using var scope = app.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var logger = scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("DatabaseMigrations");

        if (db.Database.IsSqlServer())
        {
            var conn = db.Database.GetDbConnection();
            var shouldClose = conn.State != ConnectionState.Open;
            if (shouldClose) await conn.OpenAsync(ct);

            bool hasUsersTable;
            try
            {
                await using var cmd = conn.CreateCommand();
                cmd.CommandText = "SELECT CASE WHEN OBJECT_ID(N'[dbo].[Users]', N'U') IS NOT NULL THEN 1 ELSE 0 END";
                hasUsersTable = Convert.ToInt32(await cmd.ExecuteScalarAsync(ct)) == 1;
            }
            finally
            {
                if (shouldClose) await conn.CloseAsync();
            }

            if (!hasUsersTable)
            {
                var creator = db.GetService<IRelationalDatabaseCreator>();
                await creator.CreateTablesAsync(ct);
                logger.LogInformation("Azure SQL Server application tables created cleanly.");
            }
            else
            {
                await db.Database.ExecuteSqlRawAsync("""
                    IF OBJECT_ID(N'[dbo].[UserPushTokens]', N'U') IS NULL
                    BEGIN
                        CREATE TABLE [dbo].[UserPushTokens] (
                            [Id] nvarchar(64) NOT NULL,
                            [UserId] nvarchar(128) NOT NULL,
                            [Token] nvarchar(255) NOT NULL,
                            [Platform] nvarchar(32) NOT NULL,
                            [DeviceName] nvarchar(128) NULL,
                            [CreatedAtUtc] datetimeoffset NOT NULL,
                            [UpdatedAtUtc] datetimeoffset NOT NULL,
                            CONSTRAINT [PK_UserPushTokens] PRIMARY KEY ([Id])
                        );
                        CREATE UNIQUE INDEX [IX_UserPushTokens_Token] ON [dbo].[UserPushTokens] ([Token]);
                        CREATE INDEX [IX_UserPushTokens_UserId] ON [dbo].[UserPushTokens] ([UserId]);
                    END

                    IF OBJECT_ID(N'[dbo].[OutboxMessages]', N'U') IS NULL
                    BEGIN
                        CREATE TABLE [dbo].[OutboxMessages] (
                            [Id] nvarchar(64) NOT NULL,
                            [Type] nvarchar(128) NOT NULL,
                            [PayloadJson] nvarchar(max) NOT NULL,
                            [CorrelationId] nvarchar(128) NULL,
                            [OccurredAtUtc] datetimeoffset NOT NULL,
                            [ProcessedAtUtc] datetimeoffset NULL,
                            [LockedUntilUtc] datetimeoffset NULL,
                            [RetryCount] int NOT NULL,
                            [NextRetryAtUtc] datetimeoffset NULL,
                            [LastError] nvarchar(2000) NULL,
                            [DeadLetteredAtUtc] datetimeoffset NULL,
                            CONSTRAINT [PK_OutboxMessages] PRIMARY KEY ([Id])
                        );
                        CREATE INDEX [IX_OutboxMessages_Pending]
                            ON [dbo].[OutboxMessages] ([ProcessedAtUtc], [DeadLetteredAtUtc], [NextRetryAtUtc], [OccurredAtUtc]);
                        CREATE INDEX [IX_OutboxMessages_DeadLetteredAtUtc]
                            ON [dbo].[OutboxMessages] ([DeadLetteredAtUtc]);
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Activities_IsCancelled_Date_Id' AND object_id = OBJECT_ID(N'[dbo].[Activities]'))
                    BEGIN
                        CREATE INDEX [IX_Activities_IsCancelled_Date_Id] ON [dbo].[Activities] ([IsCancelled], [Date], [ID]);
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Activities_City_Category_Date' AND object_id = OBJECT_ID(N'[dbo].[Activities]'))
                    BEGIN
                        CREATE INDEX [IX_Activities_City_Category_Date] ON [dbo].[Activities] ([City], [Category], [Date]);
                    END

                    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Activities_Price_Date' AND object_id = OBJECT_ID(N'[dbo].[Activities]'))
                    BEGIN
                        CREATE INDEX [IX_Activities_Price_Date] ON [dbo].[Activities] ([Price], [Date]);
                    END
                    """, ct);
                logger.LogInformation("Azure SQL Server schema already initialized.");
            }
        }
        else
        {
            await db.Database.MigrateAsync(ct);
            logger.LogInformation("Database migrations applied cleanly.");
        }
    }

    public static async Task RunDatabaseSeedingAsync(this WebApplication app, CancellationToken ct = default)
    {
        var enabled = app.Configuration.GetValue<bool>(
            "Seeding:Enabled",
            defaultValue: app.Environment.IsDevelopment() || app.Environment.IsEnvironment("Docker"));

        if (!enabled)
            return;

        var connectionString = app.Configuration.GetConnectionString("DefaultConnection")
            ?? app.Configuration.GetSection("ConnectionStrings:DefaultConnection").Value;

        if (string.IsNullOrWhiteSpace(connectionString))
            return;

        await using var scope = app.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var logger = scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("DatabaseSeeding");

        try
        {
            await DbSeeder.SeedAsync(db, logger, ct);
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Database seeding failed during startup.");
        }
    }
}
