using Microsoft.EntityFrameworkCore;

namespace DevMeet.API.Shared.Extensions;

public static class DatabaseExtensions
{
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

        await db.Database.MigrateAsync(ct);
        logger.LogInformation("Database migrations applied cleanly.");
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
