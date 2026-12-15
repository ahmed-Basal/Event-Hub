using System.Text.Json;
using DevMeet.API;
using DevMeet.API.Features.Comments;
using DevMeet.API.Shared;
using DevMeet.API.Shared.Extensions;
using DevMeet.API.Shared.Options;
using FastEndpoints;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Npgsql;
using Serilog;

static string? NormalizePostgresConnectionString(string? raw)
{
    if (string.IsNullOrWhiteSpace(raw)) return raw;
    if (!raw.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) &&
        !raw.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase))
        return raw;

    var uri = new Uri(raw);
    var userInfo = uri.UserInfo.Split(':', 2);
    var builder = new NpgsqlConnectionStringBuilder
    {
        Host = uri.Host,
        Port = uri.Port > 0 ? uri.Port : 5432,
        Database = uri.AbsolutePath.TrimStart('/'),
        Username = Uri.UnescapeDataString(userInfo[0]),
        Password = userInfo.Length > 1 ? Uri.UnescapeDataString(userInfo[1]) : string.Empty,
        SslMode = SslMode.Require,
        MaxPoolSize = 8,
        MinPoolSize = 0,
        ConnectionIdleLifetime = 60,
        Timeout = 15,
    };

    if (string.IsNullOrWhiteSpace(builder.Database))
        builder.Database = "postgres";

    return builder.ConnectionString;
}

if (args.Contains("--migrate-only", StringComparer.OrdinalIgnoreCase))
{
    var migrateBuilder = Host.CreateApplicationBuilder(args);
    var cs = NormalizePostgresConnectionString(
        migrateBuilder.Configuration.GetConnectionString("DefaultConnection")
        ?? migrateBuilder.Configuration.GetSection("ConnectionStrings:DefaultConnection").Value);

    migrateBuilder.Services.AddDbContext<AppDbContext>(options =>
    {
        if (DatabaseExtensions.IsSqlServerConnection(migrateBuilder.Configuration, cs))
        {
            options.UseSqlServer(cs, sql =>
            {
                sql.UseQuerySplittingBehavior(QuerySplittingBehavior.SplitQuery);
                sql.EnableRetryOnFailure(3, TimeSpan.FromSeconds(5), null);
            });
        }
        else
        {
            options.UseNpgsql(cs, npgsql =>
            {
                npgsql.UseQuerySplittingBehavior(QuerySplittingBehavior.SplitQuery);
                npgsql.EnableRetryOnFailure(3, TimeSpan.FromSeconds(5), null);
            });
        }
    });

    using var migrateHost = migrateBuilder.Build();
    await using var scope = migrateHost.Services.CreateAsyncScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    var logger = scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("DatabaseMigrator");
    if (db.Database.IsSqlServer())
    {
        logger.LogInformation("Running --migrate-only against Azure SQL Server...");
        await db.Database.EnsureCreatedAsync();
        logger.LogInformation("Azure SQL Server schema created/verified successfully.");
    }
    else
    {
        logger.LogInformation("Running --migrate-only against PostgreSQL...");
        await db.Database.MigrateAsync();
        logger.LogInformation("EF Core migrations completed successfully.");
    }
    return;
}

var exportIdx = Array.FindIndex(args, a => string.Equals(a, "--export-openapi", StringComparison.OrdinalIgnoreCase));
if (exportIdx >= 0)
{
    var outputPath = exportIdx + 1 < args.Length
        ? Path.GetFullPath(args[exportIdx + 1])
        : Path.GetFullPath("openapi.v1.json");

    var exportBuilder = WebApplication.CreateBuilder([]);
    exportBuilder.Configuration["ConnectionStrings:Redis"] = string.Empty;
    exportBuilder.Configuration["Hangfire:Enabled"] = "false";
    exportBuilder.Configuration["Outbox:BackgroundWorkerEnabled"] = "false";
    exportBuilder.WebHost.UseUrls("http://127.0.0.1:0");
    exportBuilder.Logging.SetMinimumLevel(LogLevel.Warning);

    exportBuilder.Services.AddDbContext<AppDbContext>(o =>
        o.UseNpgsql("Host=localhost;Database=devmeet_openapi"));
    exportBuilder.Services.AddAuthentication("Keycloak").AddJwtBearer("Keycloak");
    exportBuilder.Services.AddAuthorization();
    exportBuilder.Services.AddHttpContextAccessor();
    exportBuilder.Services.AddHttpClient();
    exportBuilder.Services.AddMemoryCache();
    exportBuilder.Services.AddProblemDetails();
    exportBuilder.Services.AddSingleton<DevMeetMetrics>();
    exportBuilder.Services.AddSingleton<IBackgroundJobScheduler, NoOpBackgroundJobScheduler>();
    exportBuilder.Services.AddApplicationFeatures(exportBuilder.Configuration);
    exportBuilder.Services.AddAppRedisAndCaching(exportBuilder.Configuration);
    exportBuilder.Services.AddFastEndpoints(o => o.Assemblies = [typeof(Program).Assembly]);
    exportBuilder.Services.AddAppOpenApi(exportBuilder.Configuration);

    await using var exportApp = exportBuilder.Build();
    exportApp.UseAuthentication();
    exportApp.UseAuthorization();
    exportApp.UseFastEndpoints();
    exportApp.MapOpenApi();

    await exportApp.StartAsync();
    var baseUrl = exportApp.Urls.First();
    using var http = new HttpClient();
    var openApiJson = await http.GetStringAsync($"{baseUrl}/openapi/v1.json");
    var dir = Path.GetDirectoryName(outputPath);
    if (!string.IsNullOrWhiteSpace(dir)) Directory.CreateDirectory(dir);
    await File.WriteAllTextAsync(outputPath, openApiJson);
    await exportApp.StopAsync();
    Console.WriteLine($"Exported OpenAPI document to {outputPath}");
    return;
}

var builder = WebApplication.CreateBuilder(args);

builder.AddAppAzureKeyVault();
builder.AddSerilogLogging();

builder.Services.AddOptions<ApiSettings>()
    .BindConfiguration(ApiSettings.SectionName)
    .ValidateDataAnnotations()
    .ValidateOnStart();

var connectionString = NormalizePostgresConnectionString(
    builder.Configuration.GetConnectionString("DefaultConnection")
    ?? builder.Configuration.GetSection("ConnectionStrings:DefaultConnection").Value);

if (!string.IsNullOrWhiteSpace(connectionString))
{
    builder.Configuration["ConnectionStrings:DefaultConnection"] = connectionString;
}

builder.Services.AddSingleton<SlowQueryDbCommandInterceptor>();

builder.Services.AddDbContext<AppDbContext>((sp, options) =>
{
    var slowQueryInterceptor = sp.GetRequiredService<SlowQueryDbCommandInterceptor>();

    if (DatabaseExtensions.IsSqlServerConnection(builder.Configuration, connectionString))
    {
        options.UseSqlServer(connectionString, sql =>
        {
            sql.UseQuerySplittingBehavior(QuerySplittingBehavior.SplitQuery);
            sql.EnableRetryOnFailure(maxRetryCount: 3, maxRetryDelay: TimeSpan.FromSeconds(5), errorNumbersToAdd: null);
        });
    }
    else
    {
        options.UseNpgsql(connectionString, npgsql =>
        {
            npgsql.UseQuerySplittingBehavior(QuerySplittingBehavior.SplitQuery);
            npgsql.EnableRetryOnFailure(maxRetryCount: 3, maxRetryDelay: TimeSpan.FromSeconds(5), errorCodesToAdd: null);
        });
    }

    options.AddInterceptors(slowQueryInterceptor);
});

builder.Services.AddDataProtection()
    .SetApplicationName("DevMeet.API")
    .PersistKeysToDbContext<AppDbContext>();

builder.Services.AddAppAuthentication(builder.Configuration, builder.Environment);

// Web & Platform Services + Auto-Discovered Features
builder.Services.AddFastEndpoints(o => o.Assemblies = [typeof(Program).Assembly]);
builder.Services.AddProblemDetails();
builder.Services.AddHttpContextAccessor();
builder.Services.AddHttpClient();
builder.Services.AddMemoryCache();
builder.Services.AddSingleton<DevMeetMetrics>();
builder.Services.AddResponseCompression();
builder.Services.AddTransient<ExceptionMiddleware>();

builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    if (builder.Configuration.GetValue<bool>("ForwardedHeaders:TrustAllProxies"))
    {
        options.KnownIPNetworks.Clear();
        options.KnownProxies.Clear();
    }
});

builder.Services.AddCorsPolicy(builder.Configuration);
builder.Services.AddAppSecurityServices(builder.Configuration, builder.Environment);
builder.Services.AddAppHangfire(builder.Configuration);
builder.Services.AddObservability(builder.Configuration);
builder.Services.AddAppOpenApi(builder.Configuration);
builder.Services.AddAppRedisAndCaching(builder.Configuration);
builder.Services.AddApplicationFeatures(builder.Configuration);

var app = builder.Build();

app.UseForwardedHeaders();
app.UseResponseCompression();
app.UseMiddleware<ExceptionMiddleware>();

app.UseSerilogRequestLogging(opts =>
{
    opts.MessageTemplate = "HTTP {RequestMethod} {RequestPath} responded {StatusCode} in {Elapsed:0.0000} ms";
});

app.MapPrometheusScrapingEndpoint();
app.MapHealthChecks("/health/live", new HealthCheckOptions
{
    Predicate = check => check.Tags.Contains("live"),
    ResponseWriter = WriteSafeHealthResponse
});
app.MapHealthChecks("/health/ready", new HealthCheckOptions
{
    Predicate = check => check.Tags.Contains("ready"),
    ResponseWriter = WriteSafeHealthResponse
});
app.MapHealthChecks("/health", new HealthCheckOptions
{
    Predicate = check => check.Tags.Contains("ready"),
    ResponseWriter = WriteSafeHealthResponse
});

app.UseAppScalarDocumentation();
app.UseAppCors();
app.UseAppSecurityHeaders();

app.UseAuthentication();
app.UseAuthorization();
app.UseDistributedRateLimiting();
app.UseOutputCache();

app.UseAppHangfire();
app.UseFastEndpoints();
app.MapHub<CommentHub>("/comments");

await app.ApplyDatabaseMigrationsAsync();
await app.RunDatabaseSeedingAsync();

app.Run();

static Task WriteSafeHealthResponse(HttpContext context, HealthReport report)
{
    context.Response.ContentType = "application/json; charset=utf-8";
    var payload = new
    {
        status = report.Status.ToString(),
        totalDurationMs = Math.Round(report.TotalDuration.TotalMilliseconds, 2),
        checks = report.Entries.Select(e => new
        {
            name = e.Key,
            status = e.Value.Status.ToString(),
            durationMs = Math.Round(e.Value.Duration.TotalMilliseconds, 2),
            description = e.Value.Description
        })
    };
    return context.Response.WriteAsync(JsonSerializer.Serialize(payload));
}

public partial class Program;
