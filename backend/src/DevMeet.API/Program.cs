using System.Security.Claims;
using System.Text.Json;
using DevMeet.API;
using DevMeet.API.Features.Comments;
using DevMeet.API.Features.Identity;
using DevMeet.API.Shared;
using DevMeet.API.Shared.Extensions;
using DevMeet.API.Shared.Options;
using FastEndpoints;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Microsoft.IdentityModel.Tokens;
using Serilog;

if (args.Contains("--migrate-only", StringComparer.OrdinalIgnoreCase))
{
    var migrateBuilder = Host.CreateApplicationBuilder(args);
    var cs = migrateBuilder.Configuration.GetConnectionString("DefaultConnection")
        ?? migrateBuilder.Configuration.GetSection("ConnectionStrings:DefaultConnection").Value;

    migrateBuilder.Services.AddDbContext<AppDbContext>(options =>
        options.UseNpgsql(cs, npgsql =>
        {
            npgsql.UseQuerySplittingBehavior(QuerySplittingBehavior.SplitQuery);
            npgsql.EnableRetryOnFailure(3, TimeSpan.FromSeconds(5), null);
        }));

    using var migrateHost = migrateBuilder.Build();
    await using var scope = migrateHost.Services.CreateAsyncScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    var logger = scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("DatabaseMigrator");
    logger.LogInformation("Running --migrate-only against PostgreSQL...");
    await db.Database.MigrateAsync();
    logger.LogInformation("EF Core migrations completed successfully.");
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

builder.AddSerilogLogging();

builder.Services.AddOptions<ApiSettings>()
    .BindConfiguration(ApiSettings.SectionName)
    .ValidateDataAnnotations()
    .ValidateOnStart();

var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
    ?? builder.Configuration.GetSection("ConnectionStrings:DefaultConnection").Value;

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(connectionString, npgsql =>
    {
        npgsql.UseQuerySplittingBehavior(QuerySplittingBehavior.SplitQuery);
        npgsql.EnableRetryOnFailure(maxRetryCount: 3, maxRetryDelay: TimeSpan.FromSeconds(5), errorCodesToAdd: null);
    }));

builder.Services.AddDataProtection().PersistKeysToDbContext<AppDbContext>();

// Auth (Keycloak OIDC JWT Bearer + SignalR ?access_token support)
var keycloakSection = builder.Configuration.GetSection(KeycloakOptions.SectionName);
var keycloakAuthority = keycloakSection.GetValue<string>("Authority") ?? "http://localhost:8082/realms/reactivities";
var keycloakAudience = keycloakSection.GetValue<string>("Audience") ?? "reactivities-api";
var keycloakRequireHttps = keycloakSection.GetValue<bool>("RequireHttpsMetadata", defaultValue: false);
var keycloakValidIssuer = keycloakSection.GetValue<string>("ValidIssuer") ?? keycloakAuthority;

builder.Services.AddAuthentication(options =>
{
    options.DefaultScheme = "Keycloak";
    options.DefaultAuthenticateScheme = "Keycloak";
    options.DefaultChallengeScheme = "Keycloak";
})
.AddJwtBearer("Keycloak", opt =>
{
    opt.Authority = keycloakAuthority;
    opt.Audience = keycloakAudience;
    opt.RequireHttpsMetadata = keycloakRequireHttps;
    opt.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true,
        ValidIssuer = keycloakValidIssuer,
        ValidateAudience = !string.IsNullOrEmpty(keycloakAudience),
        ValidAudiences = [keycloakAudience, "account"],
        ValidateLifetime = true,
        ClockSkew = TimeSpan.FromSeconds(30),
        NameClaimType = "preferred_username",
        RoleClaimType = ClaimTypes.Role
    };

    opt.Events = new JwtBearerEvents
    {
        OnMessageReceived = context =>
        {
            var accessToken = context.Request.Query["access_token"];
            var path = context.HttpContext.Request.Path;
            if (!string.IsNullOrEmpty(accessToken) && path.StartsWithSegments("/comments"))
            {
                context.Token = accessToken;
            }
            return Task.CompletedTask;
        }
    };
});

// Web & Platform Services + Auto-Discovered Features
builder.Services.AddFastEndpoints(o => o.Assemblies = [typeof(Program).Assembly]);
builder.Services.AddProblemDetails();
builder.Services.AddHttpContextAccessor();
builder.Services.AddHttpClient();
builder.Services.AddMemoryCache();
builder.Services.AddResponseCompression(opts => opts.EnableForHttps = true);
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
builder.Services.AddAppSecurityServices(builder.Configuration);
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
app.UseAppSecurity();

app.UseAuthentication();
app.UseAuthorization();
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
