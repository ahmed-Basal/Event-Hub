using System.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Storage;

namespace DevMeet.API.Shared.Extensions;

public static class DatabaseExtensions
{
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
