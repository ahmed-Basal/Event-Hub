using System.Linq.Expressions;
using System.Security.Cryptography;
using System.Text;
using DevMeet.API.Shared.Options;
using Hangfire;
using Hangfire.Dashboard;
using Hangfire.PostgreSql;
using Hangfire.SqlServer;

namespace DevMeet.API.Shared.Extensions;

public sealed class HangfireJobScheduler(IBackgroundJobClient client) : IBackgroundJobScheduler
{
    public string Enqueue<TJob>(Expression<Func<TJob, Task>> methodCall)
        => client.Enqueue(methodCall);

    public string Schedule<TJob>(Expression<Func<TJob, Task>> methodCall, TimeSpan delay)
        => client.Schedule(methodCall, delay);
}

public sealed class HangfireDashboardAuthorizationFilter : IDashboardAuthorizationFilter
{
    public bool Authorize(DashboardContext context)
    {
        var httpContext = context.GetHttpContext();
        var env = httpContext.RequestServices.GetService<IHostEnvironment>();
        if (env?.IsDevelopment() == true)
            return true;

        if (httpContext.User.Identity?.IsAuthenticated == true
            && httpContext.User.IsInRole(AppRoles.Admin))
        {
            return true;
        }

        var config = httpContext.RequestServices.GetService<IConfiguration>();
        var expectedUser = config?["Hangfire:DashboardUser"];
        var expectedPass = config?["Hangfire:DashboardPassword"];

        if (!string.IsNullOrWhiteSpace(expectedUser) && !string.IsNullOrWhiteSpace(expectedPass))
        {
            var authHeader = httpContext.Request.Headers.Authorization.ToString();
            if (authHeader.StartsWith("Basic ", StringComparison.OrdinalIgnoreCase))
            {
                try
                {
                    var encoded = authHeader["Basic ".Length..].Trim();
                    var decoded = Encoding.UTF8.GetString(Convert.FromBase64String(encoded));
                    var sep = decoded.IndexOf(':');
                    if (sep > 0)
                    {
                        var user = decoded[..sep];
                        var pass = decoded[(sep + 1)..];
                        if (FixedTimeEquals(user, expectedUser) && FixedTimeEquals(pass, expectedPass))
                            return true;
                    }
                }
                catch (FormatException)
                {
                    // Invalid Base64 header; fall through to challenge.
                }
            }

            httpContext.Response.Headers.WWWAuthenticate = "Basic realm=\"DevMeet Hangfire\"";
        }

        return false;
    }

    private static bool FixedTimeEquals(string a, string b)
    {
        var aHash = SHA256.HashData(Encoding.UTF8.GetBytes(a));
        var bHash = SHA256.HashData(Encoding.UTF8.GetBytes(b));
        return CryptographicOperations.FixedTimeEquals(aHash, bHash);
    }
}

public static class HangfireExtensions
{
    public static IServiceCollection AddAppHangfire(this IServiceCollection services, IConfiguration config)
    {
        services.AddOptions<HangfireOptions>()
            .BindConfiguration(HangfireOptions.SectionName)
            .ValidateDataAnnotations()
            .ValidateOnStart();

        var options = config.GetSection(HangfireOptions.SectionName).Get<HangfireOptions>() ?? new HangfireOptions();
        var connectionString = config.GetConnectionString("DefaultConnection")
            ?? config.GetSection("ConnectionStrings:DefaultConnection").Value;

        if (!options.Enabled || string.IsNullOrWhiteSpace(connectionString))
        {
            services.AddSingleton<IBackgroundJobScheduler, NoOpBackgroundJobScheduler>();
            return services;
        }

        var useSqlServer = DatabaseExtensions.IsSqlServerConnection(config, connectionString);

        services.AddHangfire(cfg =>
        {
            cfg.SetDataCompatibilityLevel(CompatibilityLevel.Version_180)
                .UseSimpleAssemblyNameTypeSerializer()
                .UseRecommendedSerializerSettings();

            if (useSqlServer)
            {
                cfg.UseSqlServerStorage(connectionString, new SqlServerStorageOptions
                {
                    SchemaName = options.SchemaName,
                    PrepareSchemaIfNecessary = true,
                    QueuePollInterval = TimeSpan.FromSeconds(15),
                    SlidingInvisibilityTimeout = TimeSpan.FromMinutes(5)
                });
            }
            else
            {
                cfg.UsePostgreSqlStorage(
                    pg => pg.UseNpgsqlConnection(connectionString),
                    new PostgreSqlStorageOptions
                    {
                        SchemaName = options.SchemaName,
                        PrepareSchemaIfNecessary = true
                    });
            }
        });

        services.AddHangfireServer(server =>
        {
            server.WorkerCount = options.WorkerCount;
            server.Queues = options.Queues;
        });

        services.AddScoped<IBackgroundJobScheduler, HangfireJobScheduler>();
        return services;
    }

    public static WebApplication UseAppHangfire(this WebApplication app)
    {
        var options = app.Configuration.GetSection(HangfireOptions.SectionName).Get<HangfireOptions>() ?? new HangfireOptions();
        var connectionString = app.Configuration.GetConnectionString("DefaultConnection")
            ?? app.Configuration.GetSection("ConnectionStrings:DefaultConnection").Value;

        if (!options.Enabled || string.IsNullOrWhiteSpace(connectionString))
            return app;

        app.UseHangfireDashboard(options.DashboardPath, new DashboardOptions
        {
            Authorization = [new HangfireDashboardAuthorizationFilter()],
            DashboardTitle = "DevMeet Background Jobs"
        });

        var recurringJobs = app.Services.GetRequiredService<IRecurringJobManager>();
        foreach (var registrar in app.Services.GetServices<IRecurringJobRegistrar>())
        {
            registrar.Register(recurringJobs);
        }

        return app;
    }
}
