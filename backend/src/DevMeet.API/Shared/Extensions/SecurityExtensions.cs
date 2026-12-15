using System.Security.Claims;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.CookiePolicy;
using Microsoft.AspNetCore.RateLimiting;

namespace DevMeet.API.Shared.Extensions;

public static class SecurityExtensions
{
    public const string AuthRateLimitPolicy = "auth";

    public static IServiceCollection AddAppSecurityServices(
        this IServiceCollection services,
        IConfiguration? config = null,
        IHostEnvironment? env = null)
    {
        services.AddHsts(options =>
        {
            options.Preload = true;
            options.IncludeSubDomains = true;
            options.MaxAge = TimeSpan.FromDays(365);
        });

        services.AddHttpsRedirection(options =>
        {
            options.RedirectStatusCode = StatusCodes.Status308PermanentRedirect;
            options.HttpsPort = config?.GetValue<int?>("HttpsPort") ?? 7223;
        });

        services.Configure<CookiePolicyOptions>(options =>
        {
            options.HttpOnly = HttpOnlyPolicy.Always;
            options.Secure = env?.IsProduction() == true
                ? CookieSecurePolicy.Always
                : CookieSecurePolicy.SameAsRequest;
            options.MinimumSameSitePolicy = SameSiteMode.Lax;
        });

        services.AddSingleton<IDistributedRateLimiter, RedisSlidingWindowRateLimiter>();

        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;

            options.OnRejected = async (context, cancellationToken) =>
            {
                context.HttpContext.Response.ContentType = "application/problem+json";

                var retryAfter = 60;
                if (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfterTimeSpan))
                {
                    retryAfter = Math.Max(1, (int)retryAfterTimeSpan.TotalSeconds);
                }

                context.HttpContext.Response.Headers.RetryAfter = retryAfter.ToString();

                await context.HttpContext.Response.WriteAsJsonAsync(new
                {
                    type = "https://httpstatuses.com/429",
                    title = "Too Many Requests",
                    status = StatusCodes.Status429TooManyRequests,
                    detail = $"Rate limit exceeded. Please try again after {retryAfter} seconds.",
                    instance = context.HttpContext.Request.Path.Value
                }, cancellationToken);
            };

            options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(httpContext =>
            {
                var path = httpContext.Request.Path.Value ?? string.Empty;
                if (path.StartsWith("/health", StringComparison.OrdinalIgnoreCase))
                {
                    return RateLimitPartition.GetNoLimiter("health");
                }

                string partitionKey;
                if (httpContext.User.Identity?.IsAuthenticated == true)
                {
                    var userId = httpContext.User.FindFirstValue(ClaimTypes.NameIdentifier)
                        ?? httpContext.User.FindFirstValue("sub")
                        ?? "authenticated";
                    partitionKey = $"user:{userId}";
                }
                else
                {
                    partitionKey = $"ip:{httpContext.Connection.RemoteIpAddress?.ToString() ?? "anonymous"}";
                }

                return RateLimitPartition.GetSlidingWindowLimiter(
                    partitionKey: partitionKey,
                    factory: _ => new SlidingWindowRateLimiterOptions
                    {
                        PermitLimit = 300,
                        Window = TimeSpan.FromMinutes(1),
                        SegmentsPerWindow = 6,
                        QueueLimit = 0
                    });
            });

            options.AddPolicy(AuthRateLimitPolicy, httpContext =>
                RateLimitPartition.GetFixedWindowLimiter(
                    partitionKey: $"auth:{httpContext.Connection.RemoteIpAddress?.ToString() ?? "anonymous"}",
                    factory: _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = 10,
                        Window = TimeSpan.FromMinutes(1),
                        QueueLimit = 0
                    }));
        });

        return services;
    }

    public static WebApplication UseAppSecurityHeaders(this WebApplication app)
    {
        var disableHttpsRedirection =
            app.Environment.IsDevelopment() ||
            app.Environment.IsEnvironment("Docker") ||
            app.Environment.IsEnvironment("Testing") ||
            app.Configuration.GetValue<bool>("DisableHttpsRedirection");

        if (!disableHttpsRedirection)
        {
            app.UseHsts();
            app.UseHttpsRedirection();
        }

        app.Use(async (context, next) =>
        {
            context.Response.Headers["X-Content-Type-Options"] = "nosniff";
            context.Response.Headers["X-Frame-Options"] = "DENY";
            context.Response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
            context.Response.Headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()";

            var path = context.Request.Path.Value ?? string.Empty;
            if (!path.StartsWith("/scalar", StringComparison.OrdinalIgnoreCase) &&
                !path.StartsWith("/hangfire", StringComparison.OrdinalIgnoreCase))
            {
                context.Response.Headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'";
            }

            await next();
        });

        app.UseCookiePolicy();

        return app;
    }

    public static WebApplication UseDistributedRateLimiting(this WebApplication app)
    {
        app.Use(async (context, next) =>
        {
            var rule = DistributedRateLimitPolicyResolver.Resolve(context.Request.Path);
            if (rule is null)
            {
                await next();
                return;
            }

            var limiter = context.RequestServices.GetRequiredService<IDistributedRateLimiter>();
            var partitionKey = DistributedRateLimitPolicyResolver.ResolvePartitionKey(context, rule);
            var evaluation = await limiter.EvaluateAsync(rule, partitionKey, context.RequestAborted);

            context.Response.Headers["X-RateLimit-Policy"] = rule.Name;
            context.Response.Headers["X-RateLimit-Limit"] = evaluation.Limit.ToString();
            context.Response.Headers["X-RateLimit-Remaining"] = evaluation.Remaining.ToString();
            context.Response.Headers["X-RateLimit-Reset"] = evaluation.ResetAfterSeconds.ToString();

            if (!evaluation.Allowed)
            {
                var metrics = context.RequestServices.GetService<DevMeetMetrics>();
                metrics?.RecordRateLimitRejection(rule.Name);

                context.Response.StatusCode = StatusCodes.Status429TooManyRequests;
                context.Response.ContentType = "application/problem+json";
                context.Response.Headers.RetryAfter = evaluation.ResetAfterSeconds.ToString();

                await context.Response.WriteAsJsonAsync(new
                {
                    type = "https://httpstatuses.com/429",
                    title = "Too Many Requests",
                    status = StatusCodes.Status429TooManyRequests,
                    detail = $"Rate limit exceeded for policy '{rule.Name}'. Please try again after {evaluation.ResetAfterSeconds} seconds.",
                    instance = context.Request.Path.Value
                }, context.RequestAborted);
                return;
            }

            await next();
        });

        return app;
    }

    public static WebApplication UseAppSecurity(this WebApplication app)
    {
        app.UseAppSecurityHeaders();
        app.UseDistributedRateLimiting();
        return app;
    }
}
